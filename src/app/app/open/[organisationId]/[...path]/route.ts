import { NextResponse } from "next/server";
import { clientEnv } from "@/env/client";
import { ORGANISATION_COOKIE, getSession } from "@/server/auth/session";

/**
 * Where links in emails lead. Someone can belong to several organisations, so this first moves to
 * the one the email is about, if they are in it, and then to the page. It changes nothing else, and
 * only ever leads to pages of the two portals.
 */
export async function GET(
  _: Request,
  { params }: RouteContext<"/app/open/[organisationId]/[...path]">,
) {
  const { organisationId, path } = await params;
  const to = (pathname: string) =>
    NextResponse.redirect(new URL(pathname, clientEnv.NEXT_PUBLIC_SITE_URL));
  const session = await getSession();
  if (!session) return to("/sign-in?notice=expired");

  const [workspace] = path;
  const member = session.memberships.some(
    (one) => one.organisationId === organisationId && one.workspace === workspace,
  );
  if (!member || !path.every((part) => /^[a-z0-9-]+$/.test(part))) return to("/app");
  const response = to(`/app/${path.join("/")}`);
  response.cookies.set(ORGANISATION_COOKIE, organisationId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return response;
}
