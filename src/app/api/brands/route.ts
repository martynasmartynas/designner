import { NextResponse } from "next/server";
import { ensureSeeded } from "@/db/seed";
import { listBrands } from "@/db/repository";

export const dynamic = "force-dynamic";

export async function GET() {
  ensureSeeded();
  return NextResponse.json({ brands: listBrands() });
}
