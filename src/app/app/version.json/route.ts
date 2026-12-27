// Version of the installer offered on /app/. Phones that installed from the website read it
// when the app starts and show an update card; Google Play updates its own installs.

import { APK } from "@/lib/arkInstall";

export const dynamic = "force-static";

export function GET() {
  return Response.json({ code: APK.code, name: APK.version });
}
