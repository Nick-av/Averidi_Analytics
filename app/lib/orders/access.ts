import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export function orderAccessCookieName(orderId: string) {
  return "order_access_" + orderId;
}

export function getRequestOrderToken(req: Request, orderId: string, explicitToken = "") {
  if (explicitToken) return explicitToken;
  const cookieHeader = req.headers.get("cookie") ?? "";
  const name = orderAccessCookieName(orderId) + "=";
  const value = cookieHeader.split(";").map((part) => part.trim()).find((part) => part.startsWith(name));
  return value ? decodeURIComponent(value.slice(name.length)) : "";
}

export async function getServerOrderToken(orderId: string) {
  const store = await cookies();
  return store.get(orderAccessCookieName(orderId))?.value ?? "";
}

export function setOrderAccessCookie(response: NextResponse, orderId: string, token: string) {
  response.cookies.set(orderAccessCookieName(orderId), token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}
