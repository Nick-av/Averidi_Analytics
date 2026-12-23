import { redirect } from "next/navigation";
import { getSessionContext } from "@/lib/auth";
import ProfileForm from "@/components/account/ProfileForm";

export default async function Profile(){
 const context=await getSessionContext();
 if(!context)redirect("/account/login");
 const u=context.user;
 return <ProfileForm impersonating={context.impersonating} initialProfile={{name:u.name||"",email:u.email||"",companyName:u.companyName||"",industry:u.industry||"",country:u.country||"",phone:u.phone||""}}/>;
}
