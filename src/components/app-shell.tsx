import { AppSidebar } from "@/components/app-sidebar";
import { ComposerDialogHost } from "@/components/composer-provider";
import { DmUnreadSync } from "@/components/dm/messages-nav-badge";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import { MobileTopBar } from "@/components/mobile-top-bar";
import { getShellData } from "@/lib/shell-data";

export async function AppShellSidebar() {
  const data = await getShellData();
  return <AppSidebar data={data} />;
}

export async function AppShellMobileTop() {
  const data = await getShellData();
  return <MobileTopBar data={data} />;
}

export async function AppShellMobileBottom() {
  const data = await getShellData();
  return (
    <>
      {data.user && !data.isBanned && (
        <>
          <DmUnreadSync
            userId={data.user.id}
            initialCount={data.unreadDmCount}
          />
          <ComposerDialogHost canPublishOfficial={data.canPublishOfficial} />
        </>
      )}
      <MobileBottomNav data={data} />
    </>
  );
}
