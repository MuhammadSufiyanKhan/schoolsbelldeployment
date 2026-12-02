import { redirect } from "next/navigation";
// The assistant used to live here under its old name: keep old bookmarks and installed copies working.
export default function OldAssistantAddress() { redirect("/assistant"); }
