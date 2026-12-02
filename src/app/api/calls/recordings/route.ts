import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-server";
import prisma from "@/lib/prisma";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

const RECORDINGS_DIR = path.join(process.cwd(), "public", "uploads", "recordings");

export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const fileId = url.searchParams.get("file");

  // Stream recording audio/video directly from PostgreSQL (survives Render ephemeral restarts)
  if (fileId) {
    const rec = await prisma.callRecording.findUnique({
      where: { id: fileId },
      select: { fileData: true, filePath: true, mimeType: true },
    });
    if (!rec) {
      return NextResponse.json({ error: "Recording not found" }, { status: 404 });
    }
    if (rec.fileData) {
      return new NextResponse(new Uint8Array(rec.fileData), {
        status: 200,
        headers: {
          "Content-Type": rec.mimeType || "video/webm",
          "Content-Length": String(rec.fileData.length),
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    }
    return NextResponse.json({ error: "Recording media unavailable" }, { status: 404 });
  }

  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const contactId = url.searchParams.get("contactId");
  const contactName = url.searchParams.get("contactName");

  const where: any = { organizationId: user.organizationId };
  if (contactId && contactName) {
    where.OR = [{ contactId }, { contactName }];
  } else if (contactId) {
    where.contactId = contactId;
  } else if (contactName) {
    where.contactName = contactName;
  }

  const recordings = await prisma.callRecording.findMany({
    where,
    select: {
      id: true,
      organizationId: true,
      roomId: true,
      contactId: true,
      contactName: true,
      mode: true,
      durationSeconds: true,
      discussionSummary: true,
      filePath: true,
      mimeType: true,
      fileSizeBytes: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return NextResponse.json({ recordings });
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    if (!file) {
      return NextResponse.json({ error: "Recording file is required" }, { status: 400 });
    }

    const roomId = String(formData.get("roomId") || "room");
    const contactId = formData.get("contactId") ? String(formData.get("contactId")) : null;
    const contactName = String(formData.get("contactName") || "Telegram Subscriber");
    const mode = String(formData.get("mode") || "AUDIO").toUpperCase() === "VIDEO" ? "VIDEO" : "AUDIO";
    const durationSeconds = Math.max(0, Number(formData.get("durationSeconds") || 0));
    const discussionSummary = String(formData.get("discussionSummary") || "").trim();

    const mimeType = file.type || (mode === "VIDEO" ? "video/webm" : "audio/webm");
    const ext = mimeType.includes("mp4") ? "mp4" : mimeType.includes("ogg") ? "ogg" : "webm";
    const fileName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Best-effort local disk write (optional)
    try {
      await fs.mkdir(RECORDINGS_DIR, { recursive: true });
      await fs.writeFile(path.join(RECORDINGS_DIR, fileName), buffer);
    } catch {}

    const created = await prisma.callRecording.create({
      data: {
        organizationId: user.organizationId,
        roomId,
        contactId,
        contactName,
        mode,
        durationSeconds,
        discussionSummary: discussionSummary || `${mode === "VIDEO" ? "Video" : "Audio"} call with ${contactName}`,
        filePath: "",
        fileData: buffer,
        mimeType,
        fileSizeBytes: buffer.length,
      },
    });

    const publicUrl = `/api/calls/recordings?file=${created.id}`;
    const recording = await prisma.callRecording.update({
      where: { id: created.id },
      data: { filePath: publicUrl },
      select: {
        id: true,
        organizationId: true,
        roomId: true,
        contactId: true,
        contactName: true,
        mode: true,
        durationSeconds: true,
        discussionSummary: true,
        filePath: true,
        mimeType: true,
        fileSizeBytes: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ success: true, recording });
  } catch (err: any) {
    console.error("[CALL RECORDING UPLOAD ERROR]", err);
    return NextResponse.json({ error: err?.message || "Failed to save recording" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("response" in auth) return auth.response;
  const { user } = auth;

  const id = new URL(req.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Recording id is required" }, { status: 400 });
  }

  const existing = await prisma.callRecording.findFirst({
    where: { id, organizationId: user.organizationId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Recording not found" }, { status: 404 });
  }

  await prisma.callRecording.delete({ where: { id: existing.id } });
  return NextResponse.json({ success: true });
}
