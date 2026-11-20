import { redirect } from "next/navigation";

export default function StartRedirectPage() {
  redirect("/assessment/identity");
}
