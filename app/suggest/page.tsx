import dynamic from "next/dynamic";

const SuggestTool = dynamic(() => import("../components/SuggestTool"), { ssr: false });

export default function SuggestPage() {
  return <SuggestTool />;
}
