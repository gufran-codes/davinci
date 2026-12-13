import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Terms" };

export default function Terms() {
  return (
    <LegalPage
      eyebrow="Early-stage MVP terms · September 2026"
      title="A thoughtful place to practice."
      other={{ href: "/privacy", label: "Read the privacy notice" }}
      lead={
        <p>
          Da Vinci is an experimental tutor for parent-supervised use across
          elementary Math, English, Science, and Social Studies. The adult
          account owner is responsible for creating child profiles and
          supervising access. Children do not create separate accounts.
        </p>
      }
      sections={[
        {
          id: "learning",
          title: "Learning support",
          body: (
            <p>
              Da Vinci provides practice and explanations. Its mastery estimates
              and observations are provisional, are not scientifically
              validated, and are not formal educational or clinical assessments.
              AI explanations can contain mistakes. Parents should review any
              concern with an appropriate educator.
            </p>
          ),
        },
        {
          id: "use",
          title: "Appropriate use",
          body: (
            <p>
              Upload only math work you are allowed to share. Keep names,
              addresses, and other personal information out of photos. Do not
              upload inappropriate content or attempt to access another family’s
              information.
            </p>
          ),
        },
        {
          id: "availability",
          title: "Availability and information",
          body: (
            <p>
              This MVP is provided for evaluation and may change or become
              unavailable. Export your records from Settings when needed. There
              are no payments or subscriptions in this version. See the Privacy
              notice for storage and optional AI processing.
            </p>
          ),
        },
        {
          id: "launch",
          title: "Before a public launch",
          callout: true,
          body: (
            <p>
              These provisional terms need operator details and legal review for
              the intended jurisdiction before public family use. They do not
              replace rights available under applicable law.
            </p>
          ),
        },
      ]}
    />
  );
}
