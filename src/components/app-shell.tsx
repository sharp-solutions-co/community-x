import { ComposerDialogHost } from "@/components/composer-provider";
import { DmUnreadSync } from "@/components/dm/messages-nav-badge";
import { MobileBottomNav } from "@/components/mobile-bottom-nav";
import { MobileTopBar } from "@/components/mobile-top-bar";
import { TopNav } from "@/components/top-nav";
import { getShellData } from "@/lib/shell-data";

export async function AppShellTopBar() {
  const data = await getShellData();
  return (
    <>
      <MobileTopBar data={data} />
      <TopNav data={data} />
    </>
  );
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
          <ComposerDialogHost
            key={data.user.id}
            canPublishOfficial={data.canPublishOfficial}
          />
        </>
      )}
      <MobileBottomNav data={data} />
    </>
  );
}
