import{redirect}from"next/navigation";
import{getSessionUser}from"@/lib/auth";
import LoginForm from"@/components/auth/LoginForm";

export default async function LoginPage({searchParams}:{searchParams:Promise<{returnTo?:string}>}){
 const user=await getSessionUser();
 if(user)redirect("/account");
 const params=await searchParams;
 const candidate=typeof params.returnTo==="string"?params.returnTo:"/account";
 const returnTo=candidate.startsWith("/")&&!candidate.startsWith("//")?candidate:"/account";
 return <main className="shell auth-shell"><LoginForm returnTo={returnTo}/></main>;
}
