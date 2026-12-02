// Settings → Delete everything (AC7.2): the server first, then everything on this device.

import { forgetConfig, signedFetch } from "./api.ts";
import { deleteDatabase, getIdentity } from "./db.ts";
import { disableNotifications } from "./push.ts";

export async function deleteEverything(): Promise<void> {
  const identity = await getIdentity();
  if (identity?.registeredAt != null) await signedFetch("DELETE", "/api/devices/me");
  await disableNotifications().catch(() => undefined);
  await deleteDatabase();
  forgetConfig();
}
