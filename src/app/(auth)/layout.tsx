import { ExampleDay } from "@/components/auth/example-day";
import { Logo } from "@/components/brand/logo";

/** Shell for /login and /signup: the product next to (on phones: above) the form. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-1 flex-col bg-background lg:grid lg:grid-cols-[minmax(0,1fr)_30rem]">
      <div className="mx-auto flex w-full max-w-md flex-col px-gutter pt-6 lg:max-w-2xl lg:px-12 lg:py-10">
        <Logo size={28} />
        <div className="mt-6 flex flex-1 flex-col lg:mt-0 lg:justify-center">
          <p className="mb-6 hidden max-w-md text-heading text-balance lg:block">
            Ein Ernährungstagebuch: Kalorien und Makros pro Tag, nach Mahlzeiten.
          </p>
          <ExampleDay />
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-md flex-col justify-center px-gutter pt-8 pb-10 lg:max-w-none lg:border-l lg:border-border lg:px-14">
        {children}
      </div>
    </main>
  );
}
