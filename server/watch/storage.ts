import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectsCommand,
  GetBucketCorsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  ListPartsCommand,
  PutBucketCorsCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
  type CORSRule,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { S3Settings } from "./config";

export interface StoredPart {
  partNumber: number;
  size: number;
}

/**
 * Where movies live. Keys are always built by the server from generated ids,
 * never from anything a browser sent.
 */
export interface MediaStorage {
  startUpload(key: string, contentType: string): Promise<string>;
  /** A link the browser can send a part to, or null to send it through us. */
  partUrl(key: string, uploadId: string, partNumber: number): Promise<string | null>;
  putPart(key: string, uploadId: string, partNumber: number, body: Buffer): Promise<void>;
  listParts(key: string, uploadId: string): Promise<StoredPart[]>;
  finishUpload(key: string, uploadId: string): Promise<void>;
  abortUpload(key: string, uploadId: string): Promise<void>;
  /** A temporary direct link for playback, or null to stream `localPath`. */
  playUrl(key: string): Promise<string | null>;
  localPath(key: string): string | null;
  put(key: string, body: string | Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  list(prefix: string): Promise<string[]>;
  removeAll(prefix: string): Promise<void>;
  /** Lets browsers send parts straight to the storage. */
  allowBrowserUploads(): Promise<void>;
}

const UPLOAD_LINK_SECONDS = 60 * 60;
const PLAY_LINK_SECONDS = 12 * 60 * 60;
const CORS_RULE_ID = "watch-together-uploads";

function isMissing(error: unknown): boolean {
  const name = (error as { name?: string } | null)?.name;
  const code = (error as { code?: string } | null)?.code;
  return name === "NoSuchKey" || name === "NotFound" || code === "ENOENT";
}

export class S3MediaStorage implements MediaStorage {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(settings: S3Settings) {
    this.bucket = settings.bucket;
    this.client = new S3Client({
      endpoint: settings.endpoint,
      region: settings.region,
      forcePathStyle: settings.forcePathStyle,
      credentials: {
        accessKeyId: settings.accessKeyId,
        secretAccessKey: settings.secretAccessKey,
      },
      // Browsers send plain bytes, so signed links must not demand a checksum.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  }

  private at(key: string) {
    return { Bucket: this.bucket, Key: key };
  }

  async startUpload(key: string, contentType: string): Promise<string> {
    const { UploadId } = await this.client.send(
      new CreateMultipartUploadCommand({ ...this.at(key), ContentType: contentType }),
    );
    if (!UploadId) throw new Error("Storage did not start the upload");
    return UploadId;
  }

  async partUrl(key: string, uploadId: string, partNumber: number): Promise<string> {
    return getSignedUrl(
      this.client,
      new UploadPartCommand({ ...this.at(key), UploadId: uploadId, PartNumber: partNumber }),
      { expiresIn: UPLOAD_LINK_SECONDS },
    );
  }

  async putPart(key: string, uploadId: string, partNumber: number, body: Buffer) {
    await this.client.send(
      new UploadPartCommand({
        ...this.at(key),
        UploadId: uploadId,
        PartNumber: partNumber,
        Body: body,
      }),
    );
  }

  private async partsWithTags(key: string, uploadId: string) {
    const parts: { PartNumber: number; ETag: string; Size: number }[] = [];
    let marker: string | undefined;
    do {
      const page = await this.client.send(
        new ListPartsCommand({
          ...this.at(key),
          UploadId: uploadId,
          PartNumberMarker: marker,
        }),
      );
      for (const part of page.Parts ?? []) {
        if (part.PartNumber && part.ETag) {
          parts.push({ PartNumber: part.PartNumber, ETag: part.ETag, Size: part.Size ?? 0 });
        }
      }
      marker = page.IsTruncated ? page.NextPartNumberMarker : undefined;
    } while (marker);
    return parts.sort((a, b) => a.PartNumber - b.PartNumber);
  }

  async listParts(key: string, uploadId: string): Promise<StoredPart[]> {
    return (await this.partsWithTags(key, uploadId)).map((part) => ({
      partNumber: part.PartNumber,
      size: part.Size,
    }));
  }

  async finishUpload(key: string, uploadId: string): Promise<void> {
    const parts = await this.partsWithTags(key, uploadId);
    await this.client.send(
      new CompleteMultipartUploadCommand({
        ...this.at(key),
        UploadId: uploadId,
        MultipartUpload: {
          Parts: parts.map(({ PartNumber, ETag }) => ({ PartNumber, ETag })),
        },
      }),
    );
  }

  async abortUpload(key: string, uploadId: string): Promise<void> {
    await this.client.send(
      new AbortMultipartUploadCommand({ ...this.at(key), UploadId: uploadId }),
    );
  }

  async playUrl(key: string): Promise<string> {
    return getSignedUrl(this.client, new GetObjectCommand(this.at(key)), {
      expiresIn: PLAY_LINK_SECONDS,
    });
  }

  localPath(): null {
    return null;
  }

  async put(key: string, body: string | Buffer, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({ ...this.at(key), Body: body, ContentType: contentType }),
    );
  }

  async get(key: string): Promise<Buffer | null> {
    try {
      const result = await this.client.send(new GetObjectCommand(this.at(key)));
      return result.Body ? Buffer.from(await result.Body.transformToByteArray()) : null;
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  }

  async list(prefix: string): Promise<string[]> {
    const keys: string[] = [];
    let token: string | undefined;
    do {
      const page = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: prefix,
          ContinuationToken: token,
        }),
      );
      for (const item of page.Contents ?? []) if (item.Key) keys.push(item.Key);
      token = page.NextContinuationToken;
    } while (token);
    return keys;
  }

  async removeAll(prefix: string): Promise<void> {
    const keys = await this.list(prefix);
    if (keys.length === 0) return;
    await this.client.send(
      new DeleteObjectsCommand({
        Bucket: this.bucket,
        Delete: { Objects: keys.map((Key) => ({ Key })) },
      }),
    );
  }

  async allowBrowserUploads(): Promise<void> {
    let rules: CORSRule[] = [];
    try {
      const current = await this.client.send(
        new GetBucketCorsCommand({ Bucket: this.bucket }),
      );
      rules = current.CORSRules ?? [];
    } catch {
      // A bucket without any rules answers with an error; start from none.
    }
    if (rules.some((rule) => rule.ID === CORS_RULE_ID)) return;
    await this.client.send(
      new PutBucketCorsCommand({
        Bucket: this.bucket,
        CORSConfiguration: {
          CORSRules: [
            ...rules,
            {
              // Any page may ask, but only a link we signed is accepted.
              ID: CORS_RULE_ID,
              AllowedOrigins: ["*"],
              AllowedMethods: ["PUT"],
              AllowedHeaders: ["*"],
              MaxAgeSeconds: 3600,
            },
          ],
        },
      }),
    );
  }
}

/** Keeps everything in one folder, for home use and for tests. */
export class LocalMediaStorage implements MediaStorage {
  private readonly root: string;

  constructor(root: string) {
    this.root = path.resolve(root);
  }

  localPath(key: string): string {
    const target = path.resolve(this.root, key);
    if (!target.startsWith(this.root + path.sep)) throw new Error("Invalid storage key");
    return target;
  }

  private partDir(key: string): string {
    return this.localPath(`${key}.parts`);
  }

  async startUpload(key: string): Promise<string> {
    await mkdir(this.partDir(key), { recursive: true });
    return "local";
  }

  async partUrl(): Promise<null> {
    return null;
  }

  async putPart(key: string, _uploadId: string, partNumber: number, body: Buffer) {
    const target = path.join(this.partDir(key), String(partNumber));
    await writeFile(`${target}.tmp`, body);
    await rename(`${target}.tmp`, target);
  }

  async listParts(key: string): Promise<StoredPart[]> {
    const names = (await readdir(this.partDir(key))).filter((name) => /^\d+$/.test(name));
    const parts = await Promise.all(
      names.map(async (name) => ({
        partNumber: Number(name),
        size: (await stat(path.join(this.partDir(key), name))).size,
      })),
    );
    return parts.sort((a, b) => a.partNumber - b.partNumber);
  }

  async finishUpload(key: string): Promise<void> {
    const target = this.localPath(key);
    await writeFile(target, "");
    for (const part of await this.listParts(key)) {
      await pipeline(
        createReadStream(path.join(this.partDir(key), String(part.partNumber))),
        createWriteStream(target, { flags: "a" }),
      );
    }
    await rm(this.partDir(key), { recursive: true, force: true });
  }

  async abortUpload(key: string): Promise<void> {
    await rm(this.partDir(key), { recursive: true, force: true });
  }

  async playUrl(): Promise<null> {
    return null;
  }

  async put(key: string, body: string | Buffer): Promise<void> {
    const target = this.localPath(key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(`${target}.tmp`, body);
    await rename(`${target}.tmp`, target);
  }

  async get(key: string): Promise<Buffer | null> {
    try {
      return await readFile(this.localPath(key));
    } catch (error) {
      if (isMissing(error)) return null;
      throw error;
    }
  }

  async list(prefix: string): Promise<string[]> {
    try {
      const entries = await readdir(this.localPath(prefix), {
        recursive: true,
        withFileTypes: true,
      });
      return entries
        .filter((entry) => entry.isFile())
        .map((entry) =>
          path
            .relative(this.root, path.join(entry.parentPath, entry.name))
            .split(path.sep)
            .join("/"),
        );
    } catch (error) {
      if (isMissing(error)) return [];
      throw error;
    }
  }

  async removeAll(prefix: string): Promise<void> {
    await rm(this.localPath(prefix), { recursive: true, force: true });
  }

  async allowBrowserUploads(): Promise<void> {}
}
