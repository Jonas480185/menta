import type { Metadata } from "next";
import { Apple, ChefHat, Dumbbell, Settings, Target, Trophy, User, UtensilsCrossed } from "lucide-react";
import { Page } from "@/components/shell/page";
import { ListGroup, ListItem, ListItemIcon } from "@/components/ui/list";
import { PageHeader } from "@/components/ui/page-header";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { getActivityLevel } from "@/domain/calories";
import { formatKcal, formatNumber } from "@/lib/format";
import { getCurrentUser, getServiceContext } from "@/server/auth/context";
import { getDefaultGoalProfile } from "@/server/services/goals";
import { listMeals } from "@/server/services/logging";
import { getProfile } from "@/server/services/profile";

export const metadata: Metadata = { title: "Profil" };

export default async function SettingsPage() {
  const ctx = await getServiceContext();
  const [user, goal, profile, meals] = await Promise.all([
    getCurrentUser(),
    getDefaultGoalProfile(ctx),
    getProfile(ctx),
    listMeals(ctx),
  ]);
  const body = [
    profile.heightCm ? `${formatNumber(profile.heightCm)} cm` : null,
    getActivityLevel(profile.activityLevel).label,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <Page>
      <PageHeader title="Profil" eyebrow={user?.name} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-section lg:grid-cols-2 lg:items-start lg:gap-x-16">
        <ListGroup variant="plain" title="Ziele und Daten">
          <ListItem
            href="/settings/goals"
            leading={<Icon icon={Target} />}
            title="Kalorien und Makros"
            description={goal ? `${formatKcal(goal.calorieTarget)} am Tag` : "Noch kein Ziel"}
          />
          <ListItem
            href="/settings/profile"
            leading={<Icon icon={User} />}
            title="Körperdaten und Aktivität"
            description={body}
          />
          <ListItem
            href="/settings/meals"
            leading={<Icon icon={UtensilsCrossed} />}
            title="Mahlzeiten"
            description={meals.map((m) => m.name).join(", ")}
          />
        </ListGroup>
        <ListGroup variant="plain" title="Bereiche">
          <ListItem href="/foods" leading={<Icon icon={Apple} />} title="Eigene Lebensmittel und Favoriten" />
          <ListItem href="/recipes" leading={<Icon icon={ChefHat} />} title="Rezepte" />
          <ListItem href="/activity" leading={<Icon icon={Dumbbell} />} title="Aktivität und Wasser" />
          <ListItem href="/achievements" leading={<Icon icon={Trophy} />} title="Erfolge" />
        </ListGroup>
        <ListGroup variant="plain" title="App">
          <ListItem
            href="/settings/account"
            leading={<Icon icon={Settings} />}
            title="Konto"
            description={user?.email}
          />
        </ListGroup>
        <section className="flex flex-col items-start gap-2">
          <h2 className="text-overline text-muted-foreground">Darstellung</h2>
          <ThemeToggle />
        </section>
      </div>
    </Page>
  );
}

function Icon({ icon: Glyph }: { icon: typeof Target }) {
  return (
    <ListItemIcon>
      <Glyph />
    </ListItemIcon>
  );
}
