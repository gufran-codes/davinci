import Link from "next/link";
import { StatusScreen } from "@/components/status-screen";

export default function NotFound() {
  return (
    <StatusScreen
      code="404"
      title="A little off the path."
      text="We couldn’t find that page."
    >
      <Link className="button" href="/app">
        Back to your space
      </Link>
      <Link className="status-link" href="/">
        Go to the home page
      </Link>
    </StatusScreen>
  );
}
