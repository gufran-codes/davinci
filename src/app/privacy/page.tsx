import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = { title: "Privacy notice" };

export default function Privacy() {
  return (
    <LegalPage
      eyebrow="Early-stage MVP notice · September 2026"
      title="Your family’s information."
      other={{ href: "/terms", label: "Read the terms" }}
      lead={
        <p>
          Da Vinci stores a parent email, a password hash, child nicknames, age
          and grade, learning goals, practice outcomes, teaching evidence, and
          uploaded homework images and documents. Conversational lessons also
          store the child&apos;s transcript, the tutor text Da Vinci generated,
          and the portion of that text reported as spoken. Saved whiteboard work
          and answer-access settings are also stored. Children do not need email
          addresses.
        </p>
      }
      sections={[
        {
          id: "use",
          title: "How information is used",
          body: (
            <p>
              Learning records help choose lessons, adjust explanations, and
              show progress to the parent. Product events help evaluate whether
              the app is useful. There are no advertising trackers or child
              social features.
            </p>
          ),
        },
        {
          id: "where",
          title: "Where it goes",
          body: (
            <p>
              This version stores records, transcripts, and private images on
              the server running Da Vinci. If its operator enables OpenAI,
              structured lesson context, selected typed board work, recent
              educational responses, a limited history of speech confirmed as
              delivered, and uploaded homework images may be sent to OpenAI for
              utterance interpretation, explanation, or concept identification.
              If realtime voice is enabled, audio is processed by LiveKit and
              the configured speech-to-text and text-to-speech providers. Da
              Vinci disables room recording, but each provider&apos;s own
              processing and retention terms still apply. Parent names, emails,
              and child nicknames are not included in tutor model requests.
            </p>
          ),
        },
        {
          id: "choices",
          title: "Your choices",
          body: (
            <p>
              You can export learning records or permanently delete your
              account, child profiles, and images in Settings. Records are kept
              until deleted. Recent learner evidence is limited to 100 entries
              per concept; structured session events and conversational
              transcripts remain until account deletion. Exports include these
              conversational records.
            </p>
          ),
        },
        {
          id: "early",
          title: "An early product",
          callout: true,
          body: (
            <p>
              This is an early-stage MVP for parent-supervised evaluation. Its
              privacy practices and legal terms require review before a public
              family launch. It does not claim COPPA, FERPA, or GDPR
              certification. The operator must provide a contact address,
              deployment-specific retention details, and applicable parental
              consent procedures before public use.
            </p>
          ),
        },
      ]}
    />
  );
}
