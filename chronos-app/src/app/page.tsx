import { redirect } from "next/navigation";

// Site-ul este doar despre asediul Sucevei din 1476.
export default function Home() {
  redirect("/epoch/asediul-sucevei");
}
