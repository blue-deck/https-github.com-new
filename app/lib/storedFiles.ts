"use client";

import { useEffect, useRef } from "react";
import { wasRefused } from "./memberApi";
import { supabase } from "./supabase";

/** The file itself could not be stored, so its record was not sent either. */
export class FileUploadError extends Error {
  /** True when the owner has used up the room for files. */
  readonly full: boolean;

  constructor(message: string) {
    super(message);
    this.name = "FileUploadError";
    this.full = /limit has been reached/i.test(message);
  }
}

/**
 * A file is stored before the record that shows it is saved. This remembers
 * the files of a form while it is open: another attempt uses what is stored
 * already, and what certainly belongs to no record goes when the form closes.
 */
export function useStoredFiles(bucket: string) {
  const places = useRef(new Map<File, string>());
  const unused = useRef(new Set<string>());

  useEffect(() => {
    const known = places.current;
    const left = unused.current;
    return () => {
      if (!left.size) return;
      void supabase.storage.from(bucket).remove([...left]);
      for (const [file, place] of known)
        if (left.has(place)) known.delete(file);
      left.clear();
    };
  }, [bucket]);

  /** Stores a file privately, once, and returns its place. */
  async function store(file: File, path: string) {
    const known = places.current.get(file);
    if (known) return known;
    const { error } = await supabase.storage
      .from(bucket)
      .upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw new FileUploadError(error.message);
    places.current.set(file, path);
    unused.current.add(path);
    return path;
  }

  /**
   * Saves the record these files belong to. When no answer arrives it may
   * have been saved, so from then on its files stay.
   */
  async function send<T>(files: readonly string[], request: () => Promise<T>) {
    const handedOver = files.filter((place) => unused.current.delete(place));
    try {
      return await request();
    } catch (error) {
      if (wasRefused(error)) {
        for (const place of handedOver) unused.current.add(place);
      }
      throw error;
    }
  }

  return { store, send };
}
