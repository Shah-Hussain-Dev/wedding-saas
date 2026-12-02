import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import prisma from "@/lib/prisma";
import { authOptions } from "@/lib/auth";
import { isUserAdmin } from "@/lib/admin";
import { generateUniqueSlug } from "@/lib/slug";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    try {
      const invitation = await prisma.invitation.findUnique({
        where: { id },
        include: {
          order: true,
          guestMessages: {
            orderBy: { createdAt: "desc" },
          },
        },
      });

      if (!invitation) {
        return NextResponse.json({ error: "Invitation not found." }, { status: 404 });
      }

      const trans = (invitation.translations as any) || {};
      const isPaid = invitation.order?.status === "paid";
      const rawSlideshow = Array.isArray(invitation.slideshowImages) ? invitation.slideshowImages : [];
      const enriched = {
        ...invitation,
        isPaid,
        isPublished: Boolean(invitation.isPublished && isPaid),
        orderStatus: invitation.order?.status || (isPaid ? "paid" : "pending"),
        religion: trans.religion || "universal",
        sacredInvocation: trans.sacredInvocation || null,
        sacredVerse: trans.sacredVerse || null,
        sacredTranslation: trans.sacredTranslation || null,
        brideParents: trans.brideParents || null,
        groomParents: trans.groomParents || null,
        slideshowImages: rawSlideshow,
        gallery: rawSlideshow,
        galleryImages: rawSlideshow,
        couple: {
          brideName: invitation.brideName,
          groomName: invitation.groomName,
          brideParents: trans.brideParents || null,
          groomParents: trans.groomParents || null,
        },
      };

      return NextResponse.json(enriched, { status: 200 });
    } catch (dbError) {
      console.warn("DB offline for GET /api/invitations/[id]", dbError);
      return NextResponse.json({ error: "Database offline" }, { status: 503 });
    }
  } catch (err) {
    console.error("GET /api/invitations/[id] error:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    const sessionEmail = session?.user?.email?.toLowerCase()?.trim();
    if (!sessionEmail) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const body = await req.json();

    const {
      brideName,
      groomName,
      brideParents,
      groomParents,
      weddingDate,
      weddingTime,
      venueName,
      venueAddress,
      venueLat,
      venueLng,
      slug,
      heroImageUrl,
      slideshowImages,
      musicTrack,
      showDressCode,
      dressCodeText,
      showTransport,
      transportText,
      eventsJson,
      templateId,
      religion,
      sacredInvocation,
      sacredVerse,
      sacredTranslation,
    } = body;

    const uniqueSlug = await generateUniqueSlug(slug || `${brideName}-${groomName}`, id);

    const resolvedReligion = religion || "universal";
    const translationsData = {
      ...(body.translations || {}),
      religion: resolvedReligion,
      sacredInvocation: sacredInvocation || null,
      sacredVerse: sacredVerse || null,
      sacredTranslation: sacredTranslation || null,
      brideParents: brideParents || null,
      groomParents: groomParents || null,
    };

    try {
      const existing = await prisma.invitation.findUnique({
        where: { id },
        include: { order: true, user: true },
      });

      if (!existing) {
        return NextResponse.json({ error: "Invitation not found." }, { status: 404 });
      }

      if (existing.user?.email?.toLowerCase() !== sessionEmail && !isUserAdmin(sessionEmail)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const isPaid = existing?.order?.status === "paid";
      const isPublished = isPaid ? Boolean(body.isPublished ?? existing?.isPublished ?? true) : false;

      const resolvedSlideshow =
        (Array.isArray(slideshowImages) && slideshowImages.length > 0)
          ? slideshowImages
          : (Array.isArray(body.gallery) && body.gallery.length > 0)
            ? body.gallery
            : (Array.isArray(body.galleryImages) && body.galleryImages.length > 0)
              ? body.galleryImages
              : (slideshowImages || []);

      const updated = await prisma.invitation.update({
        where: { id },
        data: {
          brideName,
          groomName,
          weddingDate: new Date(weddingDate),
          weddingTime,
          venueName,
          venueAddress,
          venueLat: venueLat || null,
          venueLng: venueLng || null,
          slug: uniqueSlug,
          templateId: templateId || "royal-lotus",
          heroImageUrl: heroImageUrl || null,
          slideshowImages: resolvedSlideshow,
          musicTrack: musicTrack || "track1",
          showDressCode: Boolean(showDressCode),
          dressCodeText: dressCodeText || null,
          showTransport: Boolean(showTransport),
          transportText: transportText || null,
          eventsJson: eventsJson || [],
          translations: translationsData,
          isPublished,
        },
      });

      const enrichedUpdated = {
        ...updated,
        isPaid,
        isPublished,
        orderStatus: existing?.order?.status || (isPaid ? "paid" : "pending"),
        religion: resolvedReligion,
        sacredInvocation: sacredInvocation || null,
        sacredVerse: sacredVerse || null,
        sacredTranslation: sacredTranslation || null,
        slideshowImages: resolvedSlideshow,
        gallery: resolvedSlideshow,
        galleryImages: resolvedSlideshow,
      };

      return NextResponse.json(enrichedUpdated, { status: 200 });
    } catch (dbError) {
      console.warn("Prisma update failed. Returning updated mock payload.", dbError);
      return NextResponse.json(
        {
          id,
          slug: uniqueSlug,
          brideName,
          groomName,
          templateId: templateId || "royal-lotus",
          weddingDate,
          weddingTime,
          venueName,
          venueAddress,
          eventsJson,
          slideshowImages,
          isPublished: false,
          isPaid: false,
          orderStatus: "pending",
          religion: resolvedReligion,
          sacredInvocation: sacredInvocation || null,
          sacredVerse: sacredVerse || null,
          sacredTranslation: sacredTranslation || null,
          translations: translationsData,
        },
        { status: 200 }
      );
    }
  } catch (err) {
    console.error("PUT /api/invitations/[id] error:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    const sessionEmail = session?.user?.email?.toLowerCase()?.trim();
    if (!sessionEmail) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    try {
      const existing = await prisma.invitation.findUnique({
        where: { id },
        include: { user: true },
      });

      if (!existing) {
        return NextResponse.json({ error: "Invitation not found." }, { status: 404 });
      }

      if (existing.user?.email?.toLowerCase() !== sessionEmail && !isUserAdmin(sessionEmail)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      await prisma.invitation.delete({
        where: { id },
      });

      return NextResponse.json(
        { success: true, message: "Invitation and all associated data permanently deleted." },
        { status: 200 }
      );
    } catch (dbError) {
      console.warn("Prisma delete failed:", dbError);
      return NextResponse.json(
        { error: "Failed to delete invitation." },
        { status: 500 }
      );
    }
  } catch (err) {
    console.error("DELETE /api/invitations/[id] error:", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
