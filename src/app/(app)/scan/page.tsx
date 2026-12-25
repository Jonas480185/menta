import type { Metadata } from "next";
import { Page } from "@/components/shell/page";
import { PageHeader } from "@/components/ui/page-header";
import { BarcodeScanner } from "@/components/barcode/barcode-scanner";

export const metadata: Metadata = { title: "Barcode scannen" };

export default async function ScanPage({ searchParams }: PageProps<"/scan">) {
  const sp = await searchParams;
  const q = new URLSearchParams();
  if (typeof sp.date === "string") q.set("date", sp.date);
  if (typeof sp.meal === "string") q.set("meal", sp.meal);
  return (
    <Page>
      {/* A camera picture as wide as a desktop window pushes every other way to enter a code away. */}
      <div className="space-y-4 lg:max-w-xl">
        <PageHeader title="Barcode scannen" back={{ href: `/log?${q}`, label: "Zurück" }} />
        <BarcodeScanner query={q.toString()} />
      </div>
    </Page>
  );
}
