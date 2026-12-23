import { useCallback, useEffect, useState } from "react";
import { shizukuState, type ShizukuState } from "@/lib/native/shizuku";

/** Polls, because Shizuku can be started or stopped while the app is open. */
export function useShizuku() {
  const [state, setState] = useState<ShizukuState>("checking");
  const refresh = useCallback(() => { shizukuState().then(setState); }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 2000);
    return () => clearInterval(id);
  }, [refresh]);

  return { state, refresh };
}
