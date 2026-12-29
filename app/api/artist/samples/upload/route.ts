import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { MAX_SAMPLES_PER_ARTIST, MAX_SAMPLE_BYTES, SAMPLE_CONTENT_TYPES } from "@/lib/constants";

/**
 * Issues a short-lived token so the browser can upload an audio sample straight
 * to Vercel Blob (files this size can't pass through a serverless function).
 * The sample record itself is saved by POST /api/artist/samples afterwards.
 */
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (/\.m4p$/i.test(pathname)) {
          throw new Error("Copy-protected iTunes Store songs (.m4p) can't be uploaded. Upload your own recording as an MP3 or M4A.");
        }
        const session = await auth();
        if (!session?.user?.id) throw new Error("Unauthorized");
        const artist = await db.artist.findUnique({
          where: { ownerId: session.user.id },
          select: { id: true, _count: { select: { samples: true } } },
        });
        if (!artist) throw new Error("No performer profile on this account.");
        if (artist._count.samples >= MAX_SAMPLES_PER_ARTIST) {
          throw new Error(`You can upload up to ${MAX_SAMPLES_PER_ARTIST} samples. Delete one to add another.`);
        }
        return {
          allowedContentTypes: SAMPLE_CONTENT_TYPES,
          maximumSizeInBytes: MAX_SAMPLE_BYTES,
          addRandomSuffix: true,
        };
      },
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
