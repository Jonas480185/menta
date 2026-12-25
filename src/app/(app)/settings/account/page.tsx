import type { Metadata } from "next";
import { useId } from "react";
import { Download, LogOut } from "lucide-react";
import { Page } from "@/components/shell/page";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/server/auth/context";
import { isDemoMode } from "@/server/auth/demo";
import { buttonClass } from "@/app/(auth)/_components/button-styles";
import { signOutAction } from "./actions";
import { DeleteAccount } from "./_components/delete-account";
import { NameForm } from "./_components/name-form";
import { PasswordForm } from "./_components/password-form";

export const metadata: Metadata = { title: "Konto" };

/** One concern per block: what it is on the left, the controls beside it on wide screens. */
function Section({
  title,
  description,
  children,
  tone = "default",
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  tone?: "default" | "danger";
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="grid gap-4 border-t border-border py-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-16"
    >
      <div>
        <h2 id={id} className={tone === "danger" ? "text-heading text-destructive" : "text-heading"}>
          {title}
        </h2>
        {description && <p className="mt-1 text-body-sm text-pretty text-muted-foreground">{description}</p>}
      </div>
      <div>{children}</div>
    </section>
  );
}

export default async function AccountSettingsPage() {
  const user = await requireUser();
  const demo = isDemoMode();

  return (
    <Page>
      <PageHeader title="Konto" back={{ href: "/settings", label: "Profil" }} />

      <Section title="Profil" description="So wirst du in der App angesprochen.">
        <dl className="mb-5 flex flex-col gap-1">
          <dt className="text-body-sm font-medium">E-Mail</dt>
          <dd className="text-body break-all text-muted-foreground">{user.email}</dd>
        </dl>
        {demo ? null : <NameForm defaultName={user.name} />}
      </Section>

      {demo ? (
        <Section title="Demo-Konto">
          <p className="text-body-sm text-muted-foreground">
            Du bist im gemeinsamen Demo-Konto angemeldet. Einträge, Ziele und Rezepte kannst du frei
            ausprobieren, Name, Passwort und Abmelden sind hier deaktiviert, damit die Demo für alle
            funktioniert.
          </p>
        </Section>
      ) : (
        <Section
          title="Passwort"
          description="Nach der Änderung wirst du auf allen anderen Geräten abgemeldet."
        >
          <PasswordForm email={user.email} />
        </Section>
      )}

      <Section
        title="Deine Daten"
        description="Lade alles herunter, was du hier gespeichert hast: Profil, Ziele, Mahlzeiten, Einträge, eigene Lebensmittel, Rezepte, Gewicht, Aktivitäten und Wasser, als JSON-Datei."
      >
        <a href="/settings/account/export" download className={buttonClass("secondary", "w-full sm:w-auto")}>
          <Download aria-hidden className="size-5" />
          Daten exportieren
        </a>
      </Section>

      {demo ? null : (
        <>
          <Section title="Abmelden" description="Du kannst dich jederzeit wieder anmelden.">
            <form action={signOutAction}>
              <button type="submit" className={buttonClass("secondary", "w-full sm:w-auto")}>
                <LogOut aria-hidden className="size-5" />
                Abmelden
              </button>
            </form>
          </Section>

          <Section
            title="Konto löschen"
            tone="danger"
            description="Löscht dein Konto und alle zugehörigen Daten dauerhaft. Das kann nicht rückgängig gemacht werden."
          >
            <DeleteAccount />
          </Section>
        </>
      )}
    </Page>
  );
}
