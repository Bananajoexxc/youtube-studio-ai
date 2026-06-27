/**
 * Re-sign R2 objects with a BROWSER-FRIENDLY presigned URL (no
 * x-amz-checksum-mode param, which breaks browser GETs). Pass object keys as
 * args. Run: npx tsx scripts/sign-quiz.ts _verify/quiz/still-think.jpg ...
 */
import { hydrateEnv } from "@/lib/vault";
import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

async function main() {
  await hydrateEnv("cloudflare");
  const endpoint =
    process.env.R2_ENDPOINT ||
    `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const client = new S3Client({
    region: "auto",
    endpoint,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID as string,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY as string,
    },
    // Stop the SDK adding x-amz-checksum-mode=ENABLED to the signed URL.
    responseChecksumValidation: "WHEN_REQUIRED",
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
  const bucket = process.env.R2_BUCKET || "youtube-studio-ai";
  for (const key of process.argv.slice(2)) {
    const url = await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: bucket, Key: key }),
      { expiresIn: 604800 },
    );
    console.log(url);
  }
}

main().catch((e) => {
  console.error("SIGN FAILED:", e);
  process.exit(1);
});
