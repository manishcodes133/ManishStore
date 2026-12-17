import { site } from "@/lib/site";

export function AnnouncementBar() {
  return (
    <div className="bg-ink text-white">
      <p className="container-page py-2.5 text-center text-xs font-medium tracking-wide text-white/85">{site.announcement}</p>
    </div>
  );
}
