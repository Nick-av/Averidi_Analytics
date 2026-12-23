import { NextResponse } from "next/server";
export async function GET(){return NextResponse.json({ok:true,service:"averidi",status:"live"},{headers:{"Cache-Control":"no-store"}})}
