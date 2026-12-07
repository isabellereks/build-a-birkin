import { Builder } from "@/components/builder/builder";
import { DEFAULT_CONFIG } from "@/lib/catalogue";

export default function Home() {
  return <Builder initial={DEFAULT_CONFIG} />;
}
