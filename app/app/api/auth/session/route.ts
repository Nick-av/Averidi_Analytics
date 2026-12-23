import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";

export async function GET(){
  const user=await getSessionUser();
  return NextResponse.json(
    {authenticated:Boolean(user)},
    {status:200,headers:{"Cache-Control":"private, no-store"}}
  );
}
