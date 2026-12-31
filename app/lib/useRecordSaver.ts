"use client";

import { useRef } from "react";
import { memberApi } from "./memberApi";

/**
 * Writes a new record down under the id its form has given it. Trying again
 * after a failure never makes two of them; whatever was corrected in the
 * meantime is sent as a change. Answers whether it was such another attempt.
 */
export function useRecordSaver() {
  const tried = useRef(new Set<string>());
  return {
    wasTried: (id: string) => tried.current.has(id),
    save: async (address: string, id: string, body: object) => {
      const again = tried.current.has(id);
      tried.current.add(id);
      await memberApi(address, { method: "POST", body: { ...body, id } });
      if (again) {
        await memberApi(`${address}/${id}`, { method: "PATCH", body });
      }
      return again;
    },
  };
}
