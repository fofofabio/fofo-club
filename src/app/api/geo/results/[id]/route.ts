import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { deleteGeoResult } from "@/lib/geoResults";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Same arrangement as the drift club: anyone with the link can log a result,
// but taking one off the board needs a workspace login.
export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await auth();

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  if (!UUID.test(id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await deleteGeoResult(id);

  return NextResponse.json({ ok: true });
}
