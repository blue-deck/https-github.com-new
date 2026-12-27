"use client";

import {
  type ReactNode,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useParams } from "next/navigation";
import { AccessibleImageLightbox } from "../../../components/AccessibleImageLightbox";
import HiringAccessGate from "../../../components/HiringAccessGate";
import { YachtWorkspaceBackLink } from "../../../components/YachtWorkspaceBackLink";
import { supabase } from "../../../lib/supabase";
import {
  createSafeStoragePath,
  maximumImageUploadBytes,
  safeImageUploadMimeTypes,
  validateStorageUpload,
} from "../../../lib/storage";
import {
  downloadChecklistPdfDocument,
  type ChecklistPdfRecord,
} from "../../../lib/operationsPdf";
import {
  Archive,
  AlertTriangle,
  CalendarClock,
  Camera,
  CheckCircle,
  ChevronDown,
  ClipboardList,
  Download,
  FileText,
  Hash,
  ImagePlus,
  ListChecks,
  Mail,
  Pencil,
  Phone,
  Plus,
  RefreshCcw,
  Save,
  Search,
  Send,
  UserRound,
  UserPlus,
  X,
} from "lucide-react";
import {
  canAssignChecklistDepartment,
  canAssignToCrew,
  checklistFrequencies,
  checklistTaskCategories,
  getChecklistTaskSuggestions,
  getDefaultPositionForAccountType,
  getDepartmentByPosition,
  isCaptainLevel,
  positionSelectGroups,
} from "../../../lib/yachtOperations";

type ManualChecklistTask = {
  id: string;
  text: string;
  beforePhotoFile?: File;
  beforePhotoPreview?: string;
};

type CrewEditDraft = {
  fullName: string;
  position: string;
};

type CrewCommandSection = "invite" | "status" | "directory";

const CHECKLIST_SENT_STATUS_WINDOW_MS = 24 * 60 * 60 * 1000;

export default function CrewPage({
  view = "command",
}: {
  view?: "command" | "checklists";
}) {
  const params = useParams();
  const yachtId = String(params?.id || "");
  const isChecklistSystem = view === "checklists";
  const isCrewCommand = view === "command";
  const [crew, setCrew] = useState<any[]>([]);
  const [checklists, setChecklists] = useState<any[]>([]);
  const [crewCommandSection, setCrewCommandSection] = useState<CrewCommandSection>("invite");
  const [crewDirectoryQuery, setCrewDirectoryQuery] = useState("");
  const [selectedCrew, setSelectedCrew] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [crewPublicId, setCrewPublicId] = useState("");
  const [position, setPosition] = useState("Deckhand");
  const [frequency, setFrequency] = useState("One-time");
  const [dueDate, setDueDate] = useState("");
  const [captainNote, setCaptainNote] = useState("");
  const [inviteNotice, setInviteNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [photoPreview, setPhotoPreview] = useState<{ label: string; url: string } | null>(null);
  const [expandedProgress, setExpandedProgress] = useState<string[]>([]);
  const [checklistPdfAction, setChecklistPdfAction] = useState("");
  const [operator, setOperator] = useState({
    position: "",
    department: "",
    role: "",
  });
  const [checklistSection, setChecklistSection] = useState<"builder" | "monitor" | "archive">("builder");
  const [manualType, setManualType] = useState("Custom Routine");
  const [manualCategoryId, setManualCategoryId] = useState("deck");
  const [manualTaskDraft, setManualTaskDraft] = useState("");
  const [manualTaskDraftPhoto, setManualTaskDraftPhoto] = useState<{
    file: File;
    previewUrl: string;
  } | null>(null);
  const [manualTasks, setManualTasks] = useState<ManualChecklistTask[]>([]);
  const [expandedCrewId, setExpandedCrewId] = useState("");
  const [editingCrewId, setEditingCrewId] = useState("");
  const [savingCrewId, setSavingCrewId] = useState("");
  const [crewEditDraft, setCrewEditDraft] = useState<CrewEditDraft>({
    fullName: "",
    position: "",
  });

  const assignableCrew = useMemo(() => {
    return crew.filter((member) =>
      canAssignToCrew(
        operator.position,
        operator.department,
        member.position || member.crew_profiles?.current_position,
        member.department,
        operator.role
      )
    );
  }, [crew, operator.department, operator.position, operator.role]);

  const invitedCrewCount = useMemo(
    () => crew.filter((member) => member.status !== "active").length,
    [crew]
  );

  const activeCrewCount = crew.length - invitedCrewCount;

  const filteredCrew = useMemo(() => {
    const query = crewDirectoryQuery.trim().toLocaleLowerCase("en");
    if (!query) return crew;

    return crew.filter((member) =>
      [
        member.crew_profiles?.full_name,
        member.crew_profiles?.public_crew_id,
        member.crew_profiles?.email,
        member.invited_email,
        member.crew_profiles?.phone,
        member.position,
        member.crew_profiles?.current_position,
        member.department,
      ].some((value) => String(value || "").toLocaleLowerCase("en").includes(query))
    );
  }, [crew, crewDirectoryQuery]);

  const canManageCrewDirectory = isCaptainLevel(operator.position, operator.role);

  const manualCategoryOptions = useMemo(() => {
    const allowed = checklistTaskCategories.filter((category) =>
      canAssignChecklistDepartment(
        operator.position,
        operator.department,
        category.department,
        operator.role
      )
    );
    return allowed.length ? allowed : checklistTaskCategories;
  }, [operator.department, operator.position, operator.role]);

  const activeManualCategory = useMemo(
    () =>
      checklistTaskCategories.find((category) => category.id === manualCategoryId) ||
      checklistTaskCategories[0],
    [manualCategoryId]
  );

  const manualTaskSuggestions = useMemo(
    () => getChecklistTaskSuggestions(manualTaskDraft, activeManualCategory?.id, 8),
    [activeManualCategory?.id, manualTaskDraft]
  );

  const retainedChecklists = useMemo(() => {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - 6);
    return checklists.filter((checklist) => {
      const createdAt = checklist.created_at ? new Date(checklist.created_at) : null;
      return !createdAt || createdAt >= cutoff;
    });
  }, [checklists]);

  const monitorChecklists = useMemo(
    () =>
      retainedChecklists
        .filter((checklist) => !isChecklistReadyForArchive(checklist))
        .sort((first, second) => {
          const firstOpen = first.status === "completed" ? 1 : 0;
          const secondOpen = second.status === "completed" ? 1 : 0;
          if (firstOpen !== secondOpen) return firstOpen - secondOpen;
          return new Date(second.created_at || 0).getTime() - new Date(first.created_at || 0).getTime();
        }),
    [retainedChecklists]
  );

  const checklistRecords = useMemo(
    () => retainedChecklists.filter((checklist) => isChecklistReadyForArchive(checklist)),
    [retainedChecklists]
  );

  const checklistInsights = useMemo(() => {
    const allTasks = monitorChecklists.flatMap((checklist) => checklist.yacht_checklist_items || []);
    const completedTasks = allTasks.filter((task: any) => task.completed).length;
    const openTasks = Math.max(allTasks.length - completedTasks, 0);
    const completedChecklists = monitorChecklists.filter((checklist) => checklist.status === "completed").length;
    const openChecklists = Math.max(monitorChecklists.length - completedChecklists, 0);
    const proofItems = allTasks.filter((task: any) => getTaskPhoto(task, "before") || getTaskPhoto(task, "after")).length;
    const dueSoon = monitorChecklists.filter((checklist) => {
      if (!checklist.due_date || checklist.status === "completed") return false;
      const dueTime = new Date(checklist.due_date).getTime();
      const now = Date.now();
      const threeDays = 1000 * 60 * 60 * 24 * 3;
      return dueTime >= now - threeDays && dueTime <= now + threeDays;
    }).length;
    const progress = allTasks.length ? Math.round((completedTasks / allTasks.length) * 100) : 0;

    return {
      allTasks: allTasks.length,
      completedTasks,
      openTasks,
      openChecklists,
      completedChecklists,
      proofItems,
      dueSoon,
      progress,
    };
  }, [monitorChecklists]);

  const archiveStats = useMemo(() => {
    const archivedTasks = checklistRecords.flatMap((checklist) => checklist.yacht_checklist_items || []);
    const completed = checklistRecords.filter((checklist) => checklist.status === "completed").length;
    const proofItems = archivedTasks.filter((task: any) => getTaskPhoto(task, "before") || getTaskPhoto(task, "after")).length;
    return {
      records: checklistRecords.length,
      tasks: archivedTasks.length,
      completed,
      proofItems,
    };
  }, [checklistRecords]);

  function toggleProgressCard(id: string) {
    setExpandedProgress((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  }

  function addManualTask(taskOverride?: string) {
    const task = (taskOverride || manualTaskDraft).trim();
    if (!task) return;
    if (task.length > 500) {
      alert("Checklist tasks can contain at most 500 characters.");
      return;
    }
    if (manualTasks.length >= 200) {
      alert("A checklist can contain at most 200 tasks.");
      return;
    }

    setManualTasks((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        text: task,
        beforePhotoFile: manualTaskDraftPhoto?.file,
        beforePhotoPreview: manualTaskDraftPhoto?.previewUrl,
      },
    ]);
    setManualTaskDraft("");
    setManualTaskDraftPhoto(null);
  }

  function updateManualTask(index: number, value: string) {
    setManualTasks((current) => {
      const next = [...current];
      next[index] = { ...next[index], text: value };
      return next;
    });
  }

  function removeManualTask(index: number) {
    setManualTasks((current) => {
      const removed = current[index];
      if (removed?.beforePhotoPreview) URL.revokeObjectURL(removed.beforePhotoPreview);
      return current.filter((_, taskIndex) => taskIndex !== index);
    });
  }

  function selectManualTaskPhoto(file?: File) {
    if (!file) return;
    const validationError = validateStorageUpload(
      file,
      safeImageUploadMimeTypes,
      maximumImageUploadBytes,
    );
    if (validationError) {
      alert(validationError);
      return;
    }

    if (manualTaskDraftPhoto?.previewUrl) {
      URL.revokeObjectURL(manualTaskDraftPhoto.previewUrl);
    }

    setManualTaskDraftPhoto({
      file,
      previewUrl: URL.createObjectURL(file),
    });
  }

  function removeManualTaskDraftPhoto() {
    if (manualTaskDraftPhoto?.previewUrl) {
      URL.revokeObjectURL(manualTaskDraftPhoto.previewUrl);
    }
    setManualTaskDraftPhoto(null);
  }

  async function uploadCaptainTaskPhoto(task: ManualChecklistTask) {
    if (!task.beforePhotoFile) {
      return { publicUrl: "", bucket: "", path: "", error: "" };
    }

    const path = createSafeStoragePath(
      `${yachtId}/manual-checklist/${task.id}`,
      task.beforePhotoFile,
      "before",
    );
    const bucket = "task-photos";
    const { error } = await supabase.storage
      .from(bucket)
      .upload(path, task.beforePhotoFile);

    if (!error) {
      return { publicUrl: path, bucket, path, error: "" };
    }

    return {
      publicUrl: "",
      bucket: "",
      path: "",
      error: error.message || "Task photo could not be uploaded.",
    };
  }

  async function createManualChecklist() {
    if (!selectedCrew) {
      alert("Select crew member");
      return;
    }

    const category = activeManualCategory || checklistTaskCategories[0];
    const assignmentDepartment = category.department;
    const title = `${category.label} Checklist`;
    const type = manualType.trim() || category.type || "Custom Routine";
    const tasks = manualTasks
      .map((task) => ({ ...task, text: task.text.trim() }))
      .filter((task) => Boolean(task.text));

    if (tasks.length === 0) {
      alert("Add at least one checklist task.");
      return;
    }

    const member = crew.find((item) => item.id === selectedCrew);
    if (
      !member ||
      !canAssignToCrew(
        operator.position,
        operator.department,
        member.position || member.crew_profiles?.current_position,
        member.department,
        operator.role
      )
    ) {
      alert("You can only assign checklists to crew below you in the yacht hierarchy.");
      return;
    }

    if (
      !canAssignChecklistDepartment(
        operator.position,
        operator.department,
        assignmentDepartment,
        operator.role
      )
    ) {
      alert(`${assignmentDepartment} is outside your checklist authority.`);
      return;
    }

    setLoading(true);

    const uploadedTaskPhotos: Array<{ bucket: string; path: string }> = [];
    const preparedTasks: Array<ManualChecklistTask & { beforePhotoUrl?: string }> = [];

    for (const task of tasks) {
      const upload = await uploadCaptainTaskPhoto(task);
      if (upload.error) {
        await Promise.all(
          uploadedTaskPhotos.map(({ bucket, path }) => supabase.storage.from(bucket).remove([path]))
        );
        alert(upload.error);
        setLoading(false);
        return;
      }

      if (upload.bucket && upload.path) {
        uploadedTaskPhotos.push({ bucket: upload.bucket, path: upload.path });
      }
      preparedTasks.push({ ...task, beforePhotoUrl: upload.publicUrl || undefined });
    }

    const { data: checklist, error } = await createChecklist({
      yacht_id: yachtId,
      title,
      department: assignmentDepartment,
      checklist_type: type,
      frequency,
      captain_note: captainNote || null,
      assigned_to: member?.crew_profile_id,
      due_date: dueDate || null,
      status: "open",
      recurrence_enabled: ["daily", "weekly", "monthly"].includes(
        frequency.trim().toLowerCase(),
      ),
      items: {
        frequency,
        captain_note: captainNote || null,
        tasks: tasks.map((task) => task.text),
        source_template: "manual",
        summary: "Manual BlueDeck checklist created onboard.",
      },
    });

    if (error) {
      await Promise.all(
        uploadedTaskPhotos.map(({ bucket, path }) => supabase.storage.from(bucket).remove([path]))
      );
      alert(error.message);
      setLoading(false);
      return;
    }

    const { error: itemError } = await insertChecklistItems(
      preparedTasks.map((task) => ({
        checklist_id: checklist.id,
        task_text: task.text,
        completed: false,
        beforePhotoUrl: task.beforePhotoUrl,
      }))
    );

    if (itemError) {
      await Promise.all(
        uploadedTaskPhotos.map(({ bucket, path }) => supabase.storage.from(bucket).remove([path]))
      );
      await supabase.from("yacht_checklists").delete().eq("id", checklist.id);
      alert(itemError.message);
      setLoading(false);
      return;
    }

    setManualType("Custom Routine");
    setManualTaskDraft("");
    tasks.forEach((task) => {
      if (task.beforePhotoPreview) URL.revokeObjectURL(task.beforePhotoPreview);
    });
    setManualTasks([]);
    setCaptainNote("");
    setDueDate("");
    setLoading(false);
    loadData();
  }

  async function loadData(silent = false) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      window.location.href = "/login";
      return;
    }

    const {
      data: { session },
    } = await supabase.auth.getSession();

    const response = await fetch(`/api/yachts/${encodeURIComponent(yachtId)}/crew-data`, {
      cache: "no-store",
      headers: session?.access_token
        ? {
            authorization: `Bearer ${session.access_token}`,
          }
        : {},
    });
    const payload = await response.json();

    if (!response.ok || !payload?.ok) {
      if (!silent) alert(payload?.error || "Crew data could not be loaded.");
      return;
    }

    const crewData = payload.crew || [];
    const checklistData = payload.checklists || [];

    setCrew(crewData);
    setChecklists(checklistData);
    loadCurrentOperator(crewData, user, payload.operator);
  }

  function loadCurrentOperator(crewData: any[], user: any, resolvedOperator?: any) {
    const role = normalizeAccountRole(
      resolvedOperator?.role ||
        (typeof user?.user_metadata?.role === "string" ? user.user_metadata.role : "")
    );

    const membership = crewData.find(
      (member) => member.crew_profiles?.user_id === user.id,
    );

    if (!membership && !resolvedOperator && role !== "captain" && role !== "management" && role !== "owner") {
      setOperator({ position: "", department: "", role });
      return;
    }

    const operatorPosition =
      resolvedOperator?.position ||
      membership?.position ||
      membership?.crew_profiles?.current_position ||
      getDefaultPositionForAccountType(role);

    setOperator({
      position: operatorPosition || "",
      department:
        resolvedOperator?.department ||
        membership?.department ||
        getDepartmentByPosition(operatorPosition),
      role,
    });
  }

  useEffect(() => {
    if (!yachtId) return;
    loadData();
    const interval = window.setInterval(() => loadData(true), 10000);
    return () => window.clearInterval(interval);
  }, [yachtId]);

  useEffect(() => {
    if (!photoPreview) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setPhotoPreview(null);
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [photoPreview]);

  useEffect(() => {
    if (!selectedCrew) return;
    if (!assignableCrew.some((member) => member.id === selectedCrew)) {
      setSelectedCrew("");
    }
  }, [assignableCrew, selectedCrew]);

  useEffect(() => {
    if (manualCategoryOptions.some((category) => category.id === manualCategoryId)) return;
    setManualCategoryId(manualCategoryOptions[0]?.id || "deck");
  }, [manualCategoryId, manualCategoryOptions]);

  function toggleCrewCard(memberId: string) {
    setExpandedCrewId((current) => (current === memberId ? "" : memberId));
    if (editingCrewId && editingCrewId !== memberId) setEditingCrewId("");
  }

  function startCrewEdit(member: any) {
    setExpandedCrewId(member.id);
    setEditingCrewId(member.id);
    setCrewEditDraft({
      fullName:
        member.crew_profiles?.full_name ||
        member.invited_email?.split("@")[0] ||
        "",
      position:
        member.position ||
        member.crew_profiles?.current_position ||
        "Deckhand",
    });
  }

  async function saveCrewEdit(member: any) {
    const fullName = crewEditDraft.fullName.trim();
    const nextPosition = crewEditDraft.position.trim();

    if (fullName.length < 2) {
      alert("Enter the crew member's name and surname.");
      return;
    }

    if (!nextPosition) {
      alert("Select a yacht position.");
      return;
    }

    setSavingCrewId(member.id);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const response = await fetch(`/api/yachts/${encodeURIComponent(yachtId)}/crew-data`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          ...(session?.access_token
            ? { authorization: `Bearer ${session.access_token}` }
            : {}),
        },
        body: JSON.stringify({
          membershipId: member.id,
          fullName,
          position: nextPosition,
        }),
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok || !payload?.ok) {
        alert(payload?.error || "Crew details could not be updated.");
        return;
      }

      setCrew((current) =>
        current.map((item) =>
          item.id === member.id
            ? {
                ...item,
                position: nextPosition,
                department: getDepartmentByPosition(nextPosition),
                crew_profiles: {
                  ...(item.crew_profiles || {}),
                  full_name: fullName,
                },
              }
            : item
        )
      );
      setEditingCrewId("");
      void loadData(true);
    } catch {
      alert("Crew details could not be updated. Check your connection and try again.");
    } finally {
      setSavingCrewId("");
    }
  }

  async function addCrew() {
    if (!inviteEmail && !crewPublicId) {
      alert("Crew email or Crew ID required");
      return;
    }

    setLoading(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const response = await fetch(`/api/yachts/${encodeURIComponent(yachtId)}/crew-invitations`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(session?.access_token
            ? {
                authorization: `Bearer ${session.access_token}`,
              }
            : {}),
        },
        body: JSON.stringify({
          crewId: crewPublicId.trim() || undefined,
          email: inviteEmail.trim() || undefined,
          position,
        }),
      });
      const payload = await response.json().catch(() => null);

      if (!response.ok || !payload?.ok) {
        alert(payload?.error || "Crew invitation could not be created.");
        return;
      }

      setInviteEmail("");
      setCrewPublicId("");
      setInviteNotice("Invitation is now waiting inside the crew member's My YACHT-OS portal.");
      void loadData();

      alert("Crew invitation created. The crew member will see it inside My YACHT-OS.");
      setCrewCommandSection("status");
    } catch {
      alert("Crew invitation could not be created. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function createChecklist(payload: Record<string, any>) {
    const schemaVariants = [
      payload,
      omitKeys(payload, ["captain_note"]),
      omitKeys(payload, ["frequency"]),
      omitKeys(payload, ["frequency", "captain_note"]),
      omitKeys(payload, ["items"]),
      omitKeys(payload, ["items", "captain_note"]),
      omitKeys(payload, ["items", "frequency"]),
      omitKeys(payload, ["items", "frequency", "captain_note"]),
      omitKeys(payload, ["items", "due_date"]),
      omitKeys(payload, ["items", "due_date", "status"]),
      omitKeys(payload, ["items", "frequency", "captain_note", "due_date"]),
      omitKeys(payload, ["items", "frequency", "captain_note", "due_date", "status"]),
    ];
    const variants = schemaVariants.flatMap((variant) => [
      variant,
      omitKeys(variant, ["recurrence_enabled"]),
    ]);

    let lastResponse: any = null;

    for (const variant of variants) {
      const response = await supabase
        .from("yacht_checklists")
        .insert(variant)
        .select()
        .single();

      if (!response.error) return response;
      lastResponse = response;

      if (!isSchemaCacheError(response.error)) return response;
    }

    return lastResponse;
  }

  async function insertChecklistItems(tasks: any[]) {
    const baseTasks = tasks.map((task) => omitKeys(task, ["beforePhotoUrl"]));
    const hasCaptainPhotos = tasks.some((task) => Boolean(task.beforePhotoUrl));
    const noteTasks = tasks.map((task) => ({
      ...omitKeys(task, ["beforePhotoUrl"]),
      ...(task.beforePhotoUrl
        ? { note: JSON.stringify({ before_photo_url: task.beforePhotoUrl }) }
        : {}),
    }));
    const columnTasks = tasks.map((task) => ({
      ...omitKeys(task, ["beforePhotoUrl"]),
      ...(task.beforePhotoUrl ? { before_photo_url: task.beforePhotoUrl } : {}),
    }));
    const variants = hasCaptainPhotos
      ? [
          noteTasks,
          noteTasks.map((task) => omitKeys(task, ["completed"])),
          columnTasks,
          columnTasks.map((task) => omitKeys(task, ["completed"])),
        ]
      : [
          baseTasks,
          baseTasks.map((task) => omitKeys(task, ["completed"])),
        ];

    let lastResponse: any = null;

    for (const variant of variants) {
      const response = await supabase.from("yacht_checklist_items").insert(variant);
      if (!response.error) return response;
      lastResponse = response;

      if (!isSchemaCacheError(response.error)) return response;
    }

    return lastResponse;
  }

  function getAssignedCrewLabel(checklist: any) {
    const assignedCrew = crew.find(
      (member) => member.crew_profile_id === checklist.assigned_to
    );
    return (
      assignedCrew?.crew_profiles?.full_name ||
      assignedCrew?.invited_email ||
      checklist.assigned_to ||
      "Crew member"
    );
  }

  async function downloadChecklistArchivePdf() {
    if (checklistRecords.length === 0) {
      alert("No checklist records are available in the 6-month archive.");
      return;
    }

    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 42;
    const contentWidth = pageWidth - margin * 2;
    let y = 48;

    function ensureSpace(height: number) {
      if (y + height <= pageHeight - 58) return;
      doc.setDrawColor(23, 84, 96);
      doc.line(margin, pageHeight - 44, pageWidth - margin, pageHeight - 44);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text("BlueDeck checklist archive - records are retained for 6 months.", margin, pageHeight - 28);
      doc.addPage();
      y = 48;
    }

    function writeWrapped(text: string, x: number, maxWidth: number, lineHeight = 13) {
      const lines = doc.splitTextToSize(text || "-", maxWidth);
      lines.forEach((line: string) => {
        ensureSpace(lineHeight + 3);
        doc.text(line, x, y);
        y += lineHeight;
      });
    }

    function blobToDataUrl(blob: Blob) {
      return new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
        reader.onerror = () => resolve("");
        reader.readAsDataURL(blob);
      });
    }

    function getImageDimensions(dataUrl: string) {
      return new Promise<{ width: number; height: number }>((resolve) => {
        const image = new Image();
        image.onload = () => {
          resolve({ width: image.naturalWidth || 1, height: image.naturalHeight || 1 });
        };
        image.onerror = () => resolve({ width: 1, height: 1 });
        image.src = dataUrl;
      });
    }

    async function loadProofImage(source: string) {
      try {
        const imageSource = source.startsWith("data:image/")
          ? source
          : `/api/cv-image?src=${encodeURIComponent(source)}&max=640&fit=inside`;
        const response = await fetch(imageSource, { cache: "force-cache" });
        if (!response.ok) return null;

        const blob = await response.blob();
        if (!blob.type.startsWith("image/")) return null;

        const dataUrl = await blobToDataUrl(blob);
        if (!dataUrl) return null;

        const dimensions = await getImageDimensions(dataUrl);
        return {
          dataUrl,
          width: dimensions.width,
          height: dimensions.height,
          format: dataUrl.startsWith("data:image/png") ? ("PNG" as const) : ("JPEG" as const),
        };
      } catch {
        return null;
      }
    }

    const brandLogo = await loadProofImage("/bluedeck-logo-wide-premium-transparent.png");

    async function addProofPhotos(beforeUrl?: string, afterUrl?: string) {
      const proofSources = [
        { label: "Before", url: beforeUrl },
        { label: "After", url: afterUrl },
      ].filter((proof): proof is { label: string; url: string } => Boolean(proof.url));

      if (proofSources.length === 0) return;

      const proofImages = [] as Array<{
        label: string;
        dataUrl: string;
        width: number;
        height: number;
        format: "PNG" | "JPEG";
      }>;

      for (const proof of proofSources) {
        const image = await loadProofImage(proof.url);
        if (image) proofImages.push({ label: proof.label, ...image });
      }

      if (proofImages.length === 0) return;

      const cardWidth = 92;
      const cardHeight = 76;
      const cardGap = 10;
      ensureSpace(cardHeight + 22);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(21, 94, 117);
      doc.text("Proof photos", margin + 8, y);
      y += 8;

      proofImages.forEach((proof, index) => {
        const x = margin + 8 + index * (cardWidth + cardGap);
        const imageBoxX = x + 5;
        const imageBoxY = y + 15;
        const imageBoxWidth = cardWidth - 10;
        const imageBoxHeight = cardHeight - 20;
        const scale = Math.min(imageBoxWidth / proof.width, imageBoxHeight / proof.height);
        const drawWidth = Math.max(1, proof.width * scale);
        const drawHeight = Math.max(1, proof.height * scale);

        doc.setDrawColor(210, 226, 232);
        doc.setFillColor(248, 252, 253);
        doc.roundedRect(x, y, cardWidth, cardHeight, 7, 7, "FD");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        doc.setTextColor(71, 85, 105);
        doc.text(proof.label, x + 6, y + 10);

        try {
          doc.addImage(
            proof.dataUrl,
            proof.format,
            imageBoxX + (imageBoxWidth - drawWidth) / 2,
            imageBoxY + (imageBoxHeight - drawHeight) / 2,
            drawWidth,
            drawHeight,
            undefined,
            "FAST"
          );
        } catch {
          // A proof image should never prevent the rest of the PDF archive from downloading.
        }
      });

      y += cardHeight + 8;
    }

    doc.setFillColor(7, 24, 39);
    doc.roundedRect(margin, y, contentWidth, 58, 14, 14, "F");
    if (brandLogo) {
      const logoBoxWidth = 126;
      const logoBoxHeight = 28;
      const logoScale = Math.min(
        logoBoxWidth / brandLogo.width,
        logoBoxHeight / brandLogo.height
      );
      const logoWidth = brandLogo.width * logoScale;
      const logoHeight = brandLogo.height * logoScale;
      try {
        doc.addImage(
          brandLogo.dataUrl,
          brandLogo.format,
          margin + 16,
          y + 15 + (logoBoxHeight - logoHeight) / 2,
          logoWidth,
          logoHeight,
          undefined,
          "FAST"
        );
      } catch {
        // The archive remains downloadable even when a cached logo cannot be decoded.
      }
    }
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text("Checklist Archive", margin + 162, y + 25);
    doc.setFontSize(9);
    doc.setTextColor(175, 239, 247);
    doc.text(`Last 6 months / ${checklistRecords.length} checklist records`, margin + 162, y + 43);
    y += 82;

    for (const [index, checklist] of checklistRecords.entries()) {
      const progress = getChecklistProgress(checklist);
      const tasks = checklist.yacht_checklist_items || [];
      const assignedCrew = getAssignedCrewLabel(checklist);
      const created = checklist.created_at ? formatDateTime(checklist.created_at) : "-";
      const completed = checklist.completed_at ? formatDateTime(checklist.completed_at) : "-";

      ensureSpace(126);
      doc.setDrawColor(210, 226, 232);
      doc.setFillColor(248, 252, 253);
      doc.roundedRect(margin, y, contentWidth, 86, 10, 10, "FD");

      doc.setTextColor(7, 24, 39);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text(`${index + 1}. ${checklist.title || "Checklist"}`, margin + 14, y + 20);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(`Crew: ${assignedCrew}`, margin + 14, y + 37);
      doc.text(`Department: ${checklist.department || "-"} / ${checklist.checklist_type || "-"}`, margin + 14, y + 52);
      doc.text(`Created: ${created}   Completed: ${completed}`, margin + 14, y + 67);
      doc.text(`Status: ${checklist.status || "open"}   Progress: ${progress.done}/${progress.total} (${progress.percent}%)`, pageWidth - margin - 210, y + 37);
      doc.text(`Frequency: ${getChecklistFrequency(checklist) || "-"}`, pageWidth - margin - 210, y + 52);
      doc.text(`Due: ${checklist.due_date || "-"}`, pageWidth - margin - 210, y + 67);
      y += 106;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(21, 94, 117);
      doc.text("Tasks", margin, y);
      y += 15;

      for (const [taskIndex, task] of tasks.entries()) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.6);
        doc.setTextColor(51, 65, 85);
        const beforePhoto = getTaskPhoto(task, "before");
        const afterPhoto = getTaskPhoto(task, "after");
        const status = task.completed ? "done" : "open";
        const proof = beforePhoto || afterPhoto ? " / proof" : "";
        writeWrapped(`${taskIndex + 1}. [${status}${proof}] ${task.task_text || "-"}`, margin + 8, contentWidth - 16, 12);
        await addProofPhotos(beforePhoto, afterPhoto);
      }

      const note = getChecklistNote(checklist);
      if (note) {
        y += 4;
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.6);
        doc.setTextColor(7, 24, 39);
        doc.text("Captain note", margin, y);
        y += 12;
        doc.setFont("helvetica", "normal");
        doc.setTextColor(71, 85, 105);
        writeWrapped(note, margin + 8, contentWidth - 16, 12);
      }

      y += 16;
    }

    doc.setDrawColor(23, 84, 96);
    doc.line(margin, pageHeight - 44, pageWidth - margin, pageHeight - 44);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text("BlueDeck checklist archive - records are retained for 6 months.", margin, pageHeight - 28);
    doc.save(`BlueDeck-checklist-archive-${new Date().toISOString().slice(0, 10)}.pdf`);
  }

  function toCaptainChecklistPdfRecord(checklist: any): ChecklistPdfRecord {
    return {
      title: checklist.title || "Checklist",
      assignedCrew: getAssignedCrewLabel(checklist),
      department: checklist.department,
      checklistType: checklist.checklist_type,
      frequency: getChecklistFrequency(checklist),
      status: checklist.status === "completed" ? "Completed" : "Open",
      createdAt: checklist.created_at,
      completedAt: checklist.completed_at,
      dueDate: checklist.due_date,
      captainNote: getChecklistNote(checklist),
      tasks: (checklist.yacht_checklist_items || []).map((task: any) => ({
        title: task.task_text || "Task",
        completed: Boolean(task.completed),
        completedBy: task.completed_by,
        completedAt: task.completed_at,
        beforePhoto: getTaskPhoto(task, "before"),
        afterPhoto: getTaskPhoto(task, "after"),
      })),
    };
  }

  async function downloadArchivedChecklistPdf(checklist: any) {
    const action = `archive-${checklist.id}`;
    setChecklistPdfAction(action);
    try {
      const fileName = `${checklist.title || "checklist"}`
        .normalize("NFKD")
        .replace(/[^a-zA-Z0-9-_ ]/g, "")
        .trim()
        .replace(/\s+/g, "-") || "checklist";
      await downloadChecklistPdfDocument([toCaptainChecklistPdfRecord(checklist)], {
        fileName: `${fileName}-BlueDeck.pdf`,
        title: "BlueDeck Checklist Record",
        subtitle: "Detailed archived checklist and proof record",
        retentionNote: "BlueDeck captain archive - checklist records are retained for six months.",
      });
    } finally {
      setChecklistPdfAction("");
    }
  }

  return (
    <main className="bd-app-page bd-crew-command-page bd-page-gutter min-h-screen w-full min-w-0 overflow-x-hidden bg-[linear-gradient(135deg,#fbf7ef_0%,#eef7f8_48%,#f7efe0_100%)] px-4 py-5 pb-12 text-slate-900 sm:p-6">
      <h1 className="sr-only">Yacht crew and operations</h1>
      <div className="bd-page-frame mx-auto w-full min-w-0 max-w-[1700px]">
        <div className="mb-3 flex sm:mb-5">
          <YachtWorkspaceBackLink yachtId={yachtId} />
        </div>
        {isCrewCommand && (
          <div className="mb-8 min-w-0 space-y-5 sm:mb-10">
            <section
              aria-label="Crew Command workspaces"
              className="grid min-w-0 gap-3 rounded-[30px] border border-white/70 bg-white/86 p-3 shadow-xl shadow-cyan-950/6 backdrop-blur sm:rounded-[36px] sm:p-4 md:grid-cols-3"
              role="tablist"
            >
              <CrewCommandSectionButton
                id="crew-command-invite-tab"
                controls="crew-command-invite-panel"
                active={crewCommandSection === "invite"}
                icon={<UserPlus className="h-5 w-5" />}
                title="Crew Invitation"
                text="Invite a crew member by Crew ID or email."
                meta="New invitation"
                onClick={() => setCrewCommandSection("invite")}
              />
              <CrewCommandSectionButton
                id="crew-command-status-tab"
                controls="crew-command-status-panel"
                active={crewCommandSection === "status"}
                icon={<CalendarClock className="h-5 w-5" />}
                title="Invite Status"
                text="Track waiting and accepted yacht access."
                meta={`${invitedCrewCount} waiting`}
                onClick={() => setCrewCommandSection("status")}
              />
              <CrewCommandSectionButton
                id="crew-command-directory-tab"
                controls="crew-command-directory-panel"
                active={crewCommandSection === "directory"}
                icon={<UserRound className="h-5 w-5" />}
                title="Crew Directory"
                text="Open crew details and manage onboard roles."
                meta={`${crew.length} crew`}
                onClick={() => setCrewCommandSection("directory")}
              />
            </section>

            {crewCommandSection === "invite" && (
              <section
                id="crew-command-invite-panel"
                role="tabpanel"
                aria-labelledby="crew-command-invite-tab"
                className="bd-page-hero overflow-hidden rounded-[28px] border border-cyan-100 bg-white shadow-2xl shadow-cyan-950/8 sm:rounded-[36px]"
              >
                <div className="h-1.5 bg-[linear-gradient(90deg,#083344,#22d3ee,#8ed8e6)]" />
                <div className="p-5 sm:p-8">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 items-start gap-4">
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-cyan-700 text-white shadow-[0_18px_40px_rgba(8,145,178,0.22)]">
                        <UserPlus className="h-7 w-7" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-black uppercase tracking-[0.16em] text-cyan-800">
                          Crew Invitation
                        </p>
                        <h2 className="mt-1 text-3xl font-black text-slate-950 sm:text-4xl">Send a yacht invite</h2>
                        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 sm:text-base">
                          Use the crew member&apos;s Crew ID when available. If they do not know it, enter their email instead.
                        </p>
                      </div>
                    </div>
                  </div>

                  <HiringAccessGate yachtId={yachtId}>
                  <form
                    className="mt-6 rounded-[26px] border border-slate-200 bg-slate-50/70 p-4 sm:p-6"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void addCrew();
                    }}
                  >
                    <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:items-end">
                      <label className="block min-w-0">
                        <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-600">Crew ID</span>
                        <input
                          placeholder="Example: BD-123456"
                          value={crewPublicId}
                          onChange={(event) => setCrewPublicId(event.target.value.toUpperCase())}
                          autoCapitalize="characters"
                          className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-5 py-4 text-base font-black uppercase tracking-[0.08em] text-slate-950 outline-none placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-cyan-400 focus:ring-4 focus:ring-cyan-100"
                        />
                      </label>

                      <span className="flex h-10 items-center justify-center text-xs font-black uppercase tracking-[0.14em] text-slate-400 md:mb-1 md:w-10">
                        Or
                      </span>

                      <label className="block min-w-0">
                        <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-600">Email address</span>
                        <input
                          type="email"
                          autoComplete="email"
                          placeholder="crew@example.com"
                          value={inviteEmail}
                          onChange={(event) => setInviteEmail(event.target.value)}
                          className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-5 py-4 text-base font-semibold text-slate-950 outline-none placeholder:text-slate-400 focus:border-cyan-400 focus:ring-4 focus:ring-cyan-100"
                        />
                      </label>
                    </div>

                    <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
                      <label className="block min-w-0">
                        <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-600">Yacht position</span>
                        <select
                          value={position}
                          onChange={(event) => setPosition(event.target.value)}
                          className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-5 py-4 text-base font-black text-slate-950 outline-none focus:border-cyan-400 focus:ring-4 focus:ring-cyan-100"
                        >
                          {positionSelectGroups.map((group) => (
                            <optgroup key={group.department} label={group.department}>
                              {group.positions.map((item) => (
                                <option key={item} value={item}>
                                  {item}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                      </label>

                      <button
                        type="submit"
                        disabled={loading || (!crewPublicId.trim() && !inviteEmail.trim())}
                        className="bd-primary-action bd-focus flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl bg-slate-950 px-7 py-4 text-base font-black text-white shadow-lg shadow-slate-950/15 transition hover:bg-cyan-800 disabled:cursor-not-allowed disabled:opacity-45 lg:w-auto"
                      >
                        <Send className="h-5 w-5" />
                        {loading ? "Sending..." : "Send Yacht Invite"}
                      </button>
                    </div>
                  </form>
                  </HiringAccessGate>

                  {inviteNotice && (
                    <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="font-black">Invitation sent</p>
                        <p className="mt-1 leading-6">{inviteNotice}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCrewCommandSection("status")}
                        className="bd-focus shrink-0 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-black text-white"
                      >
                        View invite status
                      </button>
                    </div>
                  )}
                </div>
              </section>
            )}

            {crewCommandSection === "status" && (
              <section
                id="crew-command-status-panel"
                role="tabpanel"
                aria-labelledby="crew-command-status-tab"
                className="bd-page-hero overflow-hidden rounded-[28px] border border-cyan-100 bg-white shadow-2xl shadow-cyan-950/8 sm:rounded-[36px]"
              >
                <div className="h-1.5 bg-[linear-gradient(90deg,#0f766e,#22d3ee,#f4bf57)]" />
                <div className="p-5 sm:p-8">
                  <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                    <div className="flex min-w-0 items-start gap-4">
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-slate-950 text-cyan-200">
                        <CalendarClock className="h-7 w-7" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-black uppercase tracking-[0.16em] text-cyan-800">Invite Status</p>
                        <h2 className="mt-1 text-3xl font-black text-slate-950 sm:text-4xl">Crew access status</h2>
                        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 sm:text-base">
                          See who is waiting to accept and who already has active yacht access.
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:min-w-[260px]">
                      <CommandCount label="Waiting" value={invitedCrewCount} tone="amber" />
                      <CommandCount label="Active" value={activeCrewCount} tone="emerald" />
                    </div>
                  </div>

                  <div className="mt-6 grid max-h-[620px] gap-3 overflow-y-auto pr-1 lg:grid-cols-2">
                    {crew.map((member) => (
                      <article key={member.id} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 shadow-sm">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p data-i18n-ignore className="truncate text-base font-black text-slate-950">
                              {member.crew_profiles?.full_name || member.invited_email || member.crew_profiles?.email || "Crew member"}
                            </p>
                            <p data-i18n-ignore className="mt-1 text-xs font-bold uppercase tracking-[0.12em] text-cyan-800">
                              {member.position || "Crew"} · {member.department || "Yacht"}
                            </p>
                          </div>
                          <span className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-[0.12em] ${
                            member.status === "active"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-800"
                          }`}>
                            {member.status || "invited"}
                          </span>
                        </div>
                        <div className="mt-3 flex items-center gap-2 border-t border-slate-200 pt-3 text-xs font-semibold text-slate-500">
                          <CalendarClock className="h-4 w-4 text-cyan-700" />
                          <span>{member.status === "active" ? "Access record" : "Invite sent"}</span>
                          <span className="text-slate-300">·</span>
                          <span data-i18n-ignore>{formatDateTime(member.created_at) || "Date unavailable"}</span>
                        </div>
                      </article>
                    ))}

                    {crew.length === 0 && (
                      <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center">
                        <UserPlus className="mx-auto h-8 w-8 text-cyan-700" />
                        <p className="mt-3 font-black text-slate-950">No invitation records yet</p>
                        <p className="mt-1 text-sm font-semibold text-slate-500">Create the first yacht invitation from Crew Invitation.</p>
                        <button
                          type="button"
                          onClick={() => setCrewCommandSection("invite")}
                          className="bd-primary-action bd-focus mt-4 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-black text-white"
                        >
                          Open Crew Invitation
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}

            {crewCommandSection === "directory" && (
              <section
                id="crew-command-directory-panel"
                role="tabpanel"
                aria-labelledby="crew-command-directory-tab"
                className="bd-page-hero overflow-hidden rounded-[28px] border border-cyan-100 bg-white shadow-2xl shadow-cyan-950/8 sm:rounded-[36px]"
              >
                <div className="h-1.5 bg-[linear-gradient(90deg,#082f49,#0891b2,#67e8f9)]" />
                <div className="p-5 sm:p-8">
                  <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                    <div className="flex min-w-0 items-start gap-4">
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-cyan-700 text-white">
                        <UserRound className="h-7 w-7" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-black uppercase tracking-[0.16em] text-cyan-800">Crew Directory</p>
                        <h2 className="mt-1 text-3xl font-black text-slate-950 sm:text-4xl">Onboard team</h2>
                        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500 sm:text-base">
                          Search the crew, open a card to review contact and yacht registration details, or update the name and onboard position.
                        </p>
                      </div>
                    </div>
                    <span className="self-start rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-black uppercase tracking-[0.12em] text-cyan-900">
                      {filteredCrew.length} of {crew.length}
                    </span>
                  </div>

                  <label className="relative mt-6 block">
                    <span className="sr-only">Search crew directory</span>
                    <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-cyan-700" />
                    <input
                      type="search"
                      value={crewDirectoryQuery}
                      onChange={(event) => setCrewDirectoryQuery(event.target.value)}
                      placeholder="Search name, Crew ID, email, phone or position"
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-4 pl-12 pr-12 text-base font-semibold text-slate-950 outline-none placeholder:text-slate-400 focus:border-cyan-400 focus:bg-white focus:ring-4 focus:ring-cyan-100"
                    />
                    {crewDirectoryQuery && (
                      <button
                        type="button"
                        onClick={() => setCrewDirectoryQuery("")}
                        aria-label="Clear crew search"
                        className="bd-focus absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-slate-500 transition hover:bg-white hover:text-rose-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </label>

                  <div className="mt-5 grid items-start gap-3 md:grid-cols-2">
                    {filteredCrew.map((member) => {
                      const expanded = expandedCrewId === member.id;
                      const editing = editingCrewId === member.id;
                      const displayName =
                        member.crew_profiles?.full_name ||
                        member.invited_email ||
                        "Crew member";
                      const memberPosition =
                        member.position ||
                        member.crew_profiles?.current_position ||
                        "Crew";
                      const memberEmail =
                        member.crew_profiles?.email ||
                        member.invited_email ||
                        "-";
                      const memberPhone = member.crew_profiles?.phone || "";

                      return (
                        <article
                          key={member.id}
                          className={`overflow-hidden rounded-2xl border bg-white shadow-sm transition ${
                            expanded
                              ? "border-cyan-300 shadow-lg shadow-cyan-950/8"
                              : "border-slate-200 hover:border-cyan-200"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleCrewCard(member.id)}
                            aria-expanded={expanded}
                            className="bd-focus flex min-h-28 w-full items-start justify-between gap-4 p-4 text-left"
                          >
                            <div className="min-w-0">
                              <p data-i18n-ignore className="truncate text-lg font-black text-slate-950">
                                {displayName}
                              </p>
                              <p data-i18n-ignore className="mt-1 text-sm font-semibold text-cyan-700">
                                {memberPosition} · {member.department || "Yacht"}
                              </p>
                              <span className={`mt-3 inline-flex rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-[0.12em] ${
                                member.status === "active"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-amber-100 text-amber-800"
                              }`}>
                                {member.status || "active"}
                              </span>
                            </div>
                            <ChevronDown className={`mt-1 h-5 w-5 shrink-0 text-slate-400 transition ${expanded ? "rotate-180 text-cyan-700" : ""}`} />
                          </button>

                          {expanded && (
                            <div className="border-t border-slate-100 bg-slate-50/75 p-4">
                              <div className="grid gap-3 sm:grid-cols-2">
                                <CrewDetail
                                  icon={<Hash className="h-4 w-4" />}
                                  label="Crew ID"
                                  value={member.crew_profiles?.public_crew_id || "-"}
                                />
                                {memberPhone && (
                                  <CrewDetail
                                    icon={<Phone className="h-4 w-4" />}
                                    label="Phone"
                                    value={memberPhone}
                                  />
                                )}
                                <CrewDetail
                                  icon={<Mail className="h-4 w-4" />}
                                  label="Email"
                                  value={memberEmail}
                                />
                                <CrewDetail
                                  icon={<CalendarClock className="h-4 w-4" />}
                                  label="Added to yacht"
                                  value={formatDateTime(member.created_at) || "-"}
                                />
                              </div>

                              {editing ? (
                                <div className="mt-4 rounded-2xl border border-cyan-200 bg-white p-4">
                                  <div className="grid gap-4 sm:grid-cols-2">
                                    <label className="block">
                                      <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">
                                        Name and surname
                                      </span>
                                      <input
                                        value={crewEditDraft.fullName}
                                        maxLength={120}
                                        onChange={(event) =>
                                          setCrewEditDraft((current) => ({
                                            ...current,
                                            fullName: event.target.value,
                                          }))
                                        }
                                        className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-semibold text-slate-950 outline-none focus:border-cyan-400"
                                      />
                                    </label>
                                    <label className="block">
                                      <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">
                                        Yacht position
                                      </span>
                                      <select
                                        value={crewEditDraft.position}
                                        onChange={(event) =>
                                          setCrewEditDraft((current) => ({
                                            ...current,
                                            position: event.target.value,
                                          }))
                                        }
                                        className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-semibold text-slate-950 outline-none focus:border-cyan-400"
                                      >
                                        {positionSelectGroups.map((group) => (
                                          <optgroup key={group.department} label={group.department}>
                                            {group.positions.map((item) => (
                                              <option key={item} value={item}>
                                                {item}
                                              </option>
                                            ))}
                                          </optgroup>
                                        ))}
                                      </select>
                                    </label>
                                  </div>
                                  <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                                    <button
                                      type="button"
                                      onClick={() => setEditingCrewId("")}
                                      disabled={savingCrewId === member.id}
                                      className="bd-focus rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-black text-slate-600 disabled:opacity-50"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void saveCrewEdit(member)}
                                      disabled={savingCrewId === member.id}
                                      className="bd-primary-action bd-focus inline-flex items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-black text-white transition hover:bg-cyan-800 disabled:opacity-50"
                                    >
                                      <Save className="h-4 w-4" />
                                      {savingCrewId === member.id ? "Saving..." : "Save changes"}
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                canManageCrewDirectory && (
                                  <button
                                    type="button"
                                    onClick={() => startCrewEdit(member)}
                                    className="bd-focus mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-200 bg-white px-4 py-2.5 text-sm font-black text-cyan-800 transition hover:bg-cyan-50 sm:w-auto"
                                  >
                                    <Pencil className="h-4 w-4" />
                                    Edit name and position
                                  </button>
                                )
                              )}
                            </div>
                          )}
                        </article>
                      );
                    })}

                    {filteredCrew.length === 0 && (
                      <div className="col-span-full rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm font-semibold text-slate-500">
                        <UserRound className="mx-auto h-8 w-8 text-cyan-700" />
                        <p className="mt-3 font-black text-slate-950">
                          {crew.length === 0 ? "No crew has been added yet" : "No crew matches this search"}
                        </p>
                        <p className="mt-1">
                          {crew.length === 0
                            ? "Send a Crew Invitation to add the first onboard team member."
                            : "Try a different name, Crew ID, email or position."}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}
          </div>
        )}

        {isChecklistSystem && (
          <section className="mb-6 grid min-w-0 gap-3 rounded-[30px] border border-white/70 bg-white/86 p-3 shadow-xl shadow-cyan-950/6 backdrop-blur sm:grid-cols-2 sm:rounded-[36px] sm:p-4 xl:grid-cols-3">
            <ChecklistSectionButton
              active={checklistSection === "builder"}
              icon={<Send className="h-5 w-5" />}
              title="Checklist Builder"
              text="Select crew, schedule work and build unlimited manual tasks."
              meta={`${manualTasks.length} task${manualTasks.length === 1 ? "" : "s"}`}
              onClick={() => setChecklistSection("builder")}
            />
            <ChecklistSectionButton
              active={checklistSection === "monitor"}
              icon={<ActivityIcon />}
              title="Sent Status"
              text="Track what crew completed, missed or attached proof to."
              meta={`${checklistInsights.openChecklists} open`}
              onClick={() => setChecklistSection("monitor")}
            />
            <ChecklistSectionButton
              active={checklistSection === "archive"}
              icon={<Archive className="h-5 w-5" />}
              title="Archive"
              text="Keep recent records and export a clean PDF archive."
              meta={`${archiveStats.records} records`}
              onClick={() => setChecklistSection("archive")}
            />
          </section>
        )}

        {isChecklistSystem && checklistSection === "builder" && (
        <div className="min-w-0">
          <div className="min-w-0 space-y-6 xl:space-y-8">
            {/*
            {isChecklistSystem && (
            <div className="overflow-hidden rounded-[28px] border border-slate-200 bg-white/90 shadow-xl shadow-cyan-950/5 sm:rounded-[36px]">
              <div className="bg-[linear-gradient(135deg,#071827_0%,#0d3143_100%)] p-5 text-white sm:p-7">
                <p className="text-xs font-black uppercase tracking-[0.18em] text-cyan-200">
                  Assignment Console
                </p>
                <h2 className="mt-2 text-3xl font-black sm:text-4xl">Create Checklist</h2>
                <p className="mt-3 text-sm leading-6 text-cyan-50/78">
                  Select crew, schedule the routine, then assign one or more verified BlueDeck templates.
                </p>
              </div>

              <div className="p-5 sm:p-7">
                <label className="text-xs font-black uppercase tracking-[0.16em] text-slate-500">
                  Crew member
                </label>
                <select
                  value={selectedCrew}
                  onChange={(e) => setSelectedCrew(e.target.value)}
                  className="mt-3 w-full rounded-2xl border border-slate-200 bg-white px-5 py-4 text-lg font-bold text-slate-950 outline-none focus:border-cyan-300"
                >
                  <option value="">Select crew</option>
                  {assignableCrew.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.crew_profiles?.full_name || member.invited_email} — {member.position}
                    </option>
                  ))}
                </select>
                {assignableCrew.length === 0 && (
                  <p className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm font-medium text-slate-600">
                    No crew below your current hierarchy is available for assignment yet.
                  </p>
                )}

                <div className="mt-5 grid gap-3">
                  <label className="block">
                    <span className="text-xs font-black uppercase tracking-[0.16em] text-slate-500">
                      Frequency
                    </span>
                    <select
                      value={frequency}
                      onChange={(e) => setFrequency(e.target.value)}
                      className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-5 py-4 text-slate-950 outline-none focus:border-cyan-300"
                    >
                      {checklistFrequencies.map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </select>
                  </label>

                </div>

                <label className="mt-5 block">
                  <span className="text-xs font-black uppercase tracking-[0.16em] text-slate-500">
                    Captain note
                  </span>
                  <textarea
                    placeholder="Optional note for the assigned crew"
                    value={captainNote}
                    onChange={(e) => setCaptainNote(e.target.value)}
                    maxLength={2000}
                    className="mt-2 h-24 w-full rounded-2xl border border-slate-200 bg-white px-5 py-4 text-slate-950 outline-none placeholder:text-slate-400 focus:border-cyan-300"
                  />
                </label>

                <div className="mt-6 rounded-3xl border border-cyan-100 bg-[#f5fcfd] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-black uppercase tracking-[0.16em] text-cyan-800">
                        Selected templates
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {selectedTemplateObjects.length
                          ? `${selectedTemplateObjects.length} routine${selectedTemplateObjects.length === 1 ? "" : "s"} ready`
                          : "Choose templates from the library"}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-950 px-3 py-1 text-sm font-black text-white">
                      {selectedTemplates.length}
                    </span>
                  </div>

                  <div className="mt-4 space-y-2">
                    {selectedTemplateObjects.slice(0, 4).map((template) => (
                      <div key={template.id} className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 shadow-sm">
                        <div className="min-w-0">
                          <p className="truncate font-black text-slate-950">{template.title}</p>
                          <p className="text-xs font-semibold text-cyan-700">
                            {template.department} · {frequency === "Template default" ? template.frequency : frequency}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleTemplate(template.id)}
                          className="bd-focus flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-[#b9423b]"
                          title="Remove selected checklist"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ))}

                    {selectedTemplateObjects.length > 4 && (
                      <p className="rounded-2xl bg-white px-4 py-3 text-sm font-bold text-slate-500">
                        +{selectedTemplateObjects.length - 4} more selected
                      </p>
                    )}
                  </div>
                </div>

                <button
                  onClick={assignSelectedChecklists}
                  disabled={loading}
                  className="mt-5 flex w-full items-center justify-center gap-3 rounded-2xl bg-slate-950 py-4 text-lg font-black text-white shadow-lg shadow-slate-950/15 transition hover:bg-cyan-800 disabled:opacity-60"
                >
                  {loading ? "Assigning..." : "Assign Selected Checklists"}
                </button>
              </div>
            </div>
            )}
            */}

            {isChecklistSystem && (
            <div className="min-w-0">
              <div className="overflow-hidden rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm shadow-slate-950/5 sm:p-6">
                <div className="grid min-w-0 gap-4 border-b border-slate-200 pb-6 sm:grid-cols-2 xl:grid-cols-5">
                  <label className="block min-w-0 sm:col-span-2 xl:col-span-3">
                    <span className="text-xs font-black uppercase tracking-[0.16em] text-slate-500">
                      Crew member
                    </span>
                    <select
                      value={selectedCrew}
                      onChange={(event) => setSelectedCrew(event.target.value)}
                      className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-5 py-4 text-lg font-bold text-slate-950 outline-none focus:border-cyan-300"
                    >
                      <option value="">Select crew</option>
                      {assignableCrew.map((member) => (
                        <option key={member.id} value={member.id}>
                          {member.crew_profiles?.full_name || member.invited_email} - {member.position}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block min-w-0 xl:col-span-1">
                    <span className="text-xs font-black uppercase tracking-[0.16em] text-slate-500">
                      Task category
                    </span>
                    <select
                      value={manualCategoryId}
                      onChange={(event) => {
                        const nextCategory = checklistTaskCategories.find((category) => category.id === event.target.value);
                        setManualCategoryId(event.target.value);
                        if (nextCategory) {
                          setManualType(nextCategory.type);
                        }
                      }}
                      className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-4 text-slate-950 outline-none focus:border-cyan-300"
                    >
                      {manualCategoryOptions.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block min-w-0 xl:col-span-1">
                    <span className="text-xs font-black uppercase tracking-[0.16em] text-slate-500">
                      Frequency
                    </span>
                    <select
                      value={frequency}
                      onChange={(event) => setFrequency(event.target.value)}
                      className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-5 py-4 text-slate-950 outline-none focus:border-cyan-300"
                    >
                      {checklistFrequencies
                        .filter((item) => item !== "Template default")
                        .map((item) => (
                          <option key={item} value={item}>{item}</option>
                        ))}
                    </select>
                  </label>

                </div>

                {assignableCrew.length === 0 && (
                  <p className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-slate-600">
                    No crew below your current hierarchy is available for assignment yet.
                  </p>
                )}

                <div className="border-b border-slate-200 py-6">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-black uppercase tracking-[0.16em] text-cyan-800">
                        Checklist tasks
                      </p>
                      <p className="mt-1 text-sm font-medium text-slate-500">
                        Type a task, select a suggestion or add your own wording.
                      </p>
                    </div>
                    <span className="rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1.5 text-xs font-black uppercase tracking-[0.12em] text-cyan-900">
                      {`${manualTasks.length} task${manualTasks.length === 1 ? "" : "s"}`}
                    </span>
                  </div>
                  <div className="relative">
                    <div className="flex gap-2">
                      <input
                        value={manualTaskDraft}
                        aria-label="New checklist task"
                        onChange={(event) => setManualTaskDraft(event.target.value)}
                        maxLength={500}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            addManualTask();
                          }
                        }}
                        placeholder="Start typing a yacht task"
                        className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 outline-none placeholder:text-slate-400 focus:border-cyan-300"
                      />
                      <label
                        className={`bd-focus flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-2xl border transition ${
                          manualTaskDraftPhoto
                            ? "border-cyan-400 bg-cyan-50 text-cyan-800"
                            : "border-slate-200 bg-white text-slate-500 hover:border-cyan-300 hover:text-cyan-800"
                        }`}
                        title="Add a before photo to this task"
                      >
                        <ImagePlus className="h-5 w-5" aria-hidden="true" />
                        <span className="sr-only">Add task before photo</span>
                        <input
                          type="file"
                          accept={Array.from(safeImageUploadMimeTypes).join(",")}
                          className="sr-only"
                          onChange={(event) => {
                            selectManualTaskPhoto(event.target.files?.[0]);
                            event.currentTarget.value = "";
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => addManualTask()}
                        aria-label="Add manual checklist item"
                        className="bd-primary-action bd-focus flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-950 text-white shadow-lg shadow-slate-950/12 transition hover:bg-cyan-800"
                        title="Add manual checklist item"
                      >
                        <Plus className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>

                    {manualTaskDraftPhoto && (
                      <div className="mt-3 flex items-center gap-3 rounded-2xl border border-cyan-200 bg-cyan-50 p-3">
                        <img
                          src={manualTaskDraftPhoto.previewUrl}
                          alt="Task before preview"
                          className="h-16 w-20 shrink-0 rounded-xl bg-white object-contain"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-black text-slate-950">Before photo ready</p>
                          <p className="mt-1 truncate text-xs font-semibold text-slate-500">
                            {manualTaskDraftPhoto.file.name}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={removeManualTaskDraftPhoto}
                          aria-label="Remove task photo"
                          className="bd-focus flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-rose-600 shadow-sm"
                          title="Remove task photo"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    )}

                    {manualTaskDraft.trim() && (
                      <div className="mt-3 overflow-hidden rounded-2xl border border-cyan-100 bg-white shadow-lg shadow-cyan-950/8">
                        {manualTaskSuggestions.map((suggestion) => (
                          <button
                            key={`${suggestion.categoryId}-${suggestion.task}`}
                            type="button"
                            onClick={() => addManualTask(suggestion.task)}
                            className="bd-focus flex w-full items-start justify-between gap-4 border-b border-slate-100 px-4 py-3 text-left text-sm font-semibold text-slate-700 transition last:border-b-0 hover:bg-cyan-50"
                          >
                            <span>{suggestion.task}</span>
                            <span className="shrink-0 rounded-full bg-cyan-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.12em] text-cyan-800">
                              {activeManualCategory?.label}
                            </span>
                          </button>
                        ))}
                        {manualTaskDraft.trim() && !manualTaskSuggestions.some((suggestion) => suggestion.task.toLowerCase() === manualTaskDraft.trim().toLowerCase()) && (
                          <button
                            type="button"
                            onClick={() => addManualTask()}
                            className="bd-focus flex w-full items-center justify-between gap-4 px-4 py-3 text-left text-sm font-black text-slate-950 transition hover:bg-cyan-50"
                          >
                            <span>Add custom task</span>
                            <span className="truncate text-xs font-semibold text-cyan-800">{manualTaskDraft.trim()}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-4 space-y-2">
                    {manualTasks.map((task, index) => (
                      <div key={task.id} className="flex items-start gap-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-2">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-900 text-xs font-black text-white">
                          {index + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <input
                            value={task.text}
                            aria-label={`Checklist task ${index + 1}`}
                            onChange={(event) => updateManualTask(index, event.target.value)}
                            maxLength={500}
                            className="w-full min-w-0 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 outline-none focus:border-cyan-300"
                          />
                          {task.beforePhotoPreview && (
                            <div className="mt-2 flex items-center gap-3 rounded-xl border border-cyan-100 bg-white p-2">
                              <img
                                src={task.beforePhotoPreview}
                                alt={`Before photo for task ${index + 1}`}
                                className="h-12 w-16 rounded-lg bg-slate-100 object-contain"
                              />
                              <div>
                                <p className="text-xs font-black uppercase tracking-[0.12em] text-cyan-800">
                                  Before photo
                                </p>
                                <p className="mt-1 text-xs font-semibold text-slate-500">
                                  Crew will only need to add the after photo.
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeManualTask(index)}
                          className="bd-focus flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-rose-100 bg-white text-[#b9423b] transition hover:border-rose-200 hover:bg-rose-50"
                          title="Remove manual item"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ))}

                    {manualTasks.length === 0 && (
                      <p className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-500">
                        Add manual checklist items here.
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 pt-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
                  <label className="block">
                    <span className="text-xs font-black uppercase tracking-[0.16em] text-slate-500">
                      Captain note
                    </span>
                    <textarea
                      placeholder="Optional note for the assigned crew"
                      value={captainNote}
                      onChange={(event) => setCaptainNote(event.target.value)}
                      maxLength={2000}
                      className="mt-2 h-20 w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-950 outline-none placeholder:text-slate-400 focus:border-cyan-300"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={createManualChecklist}
                    disabled={loading || manualTasks.length === 0 || !selectedCrew}
                    className="bd-primary-action bd-focus flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl bg-cyan-700 px-6 py-4 text-base font-black text-white shadow-lg shadow-cyan-700/20 transition hover:bg-slate-950 disabled:cursor-not-allowed disabled:opacity-45 lg:w-auto"
                  >
                    <ListChecks className="h-5 w-5" />
                    {loading ? "Sending..." : "Send"}
                  </button>
                </div>
              </div>
            </div>
            )}

          </div>

          <div className="min-w-0 space-y-6 xl:space-y-8">
            {/*
            {isChecklistSystem && (
            <div className="min-w-0 rounded-[28px] border border-slate-200 bg-white/90 p-5 shadow-xl shadow-cyan-950/5 sm:rounded-[36px] sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-5">
                <div className="flex min-w-0 items-start gap-4">
                  <DepartmentIcon department="Command" />
                  <div className="min-w-0">
                    <p className="font-semibold uppercase tracking-[0.18em] text-cyan-700">
                      Professional Yacht Library
                    </p>
                    <h2 className="text-3xl font-black sm:text-5xl">
                      {activeChecklistPackData?.title || "Checklist System"}
                    </h2>
                    <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-500 sm:text-base">
                      {activeChecklistPackData?.subtitle ||
                        "Command, deck, engineering, interior, galley, safety, toys and guest operations are grouped for fast assignment without crowding the page."}
                    </p>
                  </div>
                </div>

                <div className="w-full rounded-3xl border border-cyan-100 bg-cyan-50 px-5 py-4 text-sm text-slate-600 sm:w-auto">
                  <p className="font-black text-slate-950">{operator.position}</p>
                  <p className="mt-1">
                    {availableTemplates.length === checklistTemplates.length
                      ? "Full captain access"
                      : `Allowed: ${assignableDepartments.join(", ") || operator.department}`}
                  </p>
                </div>
              </div>

              <div className="mt-6 grid min-w-0 grid-cols-1 gap-2 rounded-[28px] border border-slate-200 bg-slate-50/80 p-2 min-[480px]:grid-cols-2 md:grid-cols-3 2xl:grid-cols-4">
                {checklistLibraryPacks.map((pack) => (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => openChecklistPack(pack.id)}
                    className={`bd-focus flex min-w-0 items-center gap-2 rounded-2xl px-4 py-3 text-left text-sm font-black transition ${
                      activeChecklistPack === pack.id
                        ? "bg-slate-950 text-white shadow-lg shadow-slate-950/12"
                        : "bg-white text-slate-600 hover:bg-cyan-50 hover:text-cyan-900"
                    }`}
                  >
                    <span className="shrink-0"><PackIcon packId={pack.id} /></span>
                    <span className="min-w-0 truncate">{pack.title}</span>
                  </button>
                ))}
              </div>

              <div className="mt-5 rounded-[28px] border border-cyan-100 bg-[linear-gradient(135deg,#f7fdff_0%,#ffffff_100%)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-black uppercase tracking-[0.16em] text-cyan-800">
                      Active pack
                    </p>
                    <p className="mt-1 text-lg font-black text-slate-950">
                      {activeChecklistPackData?.title}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs font-black uppercase tracking-[0.12em]">
                    <span className="rounded-full bg-cyan-100 px-3 py-1.5 text-cyan-900">
                      {activeChecklistPackData?.templateIds.length || 0} templates
                    </span>
                    <span className="rounded-full bg-slate-950 px-3 py-1.5 text-white">
                      {activeChecklistPackData?.cadence}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 grid min-w-0 gap-3 sm:mt-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.9fr)_minmax(0,0.9fr)] lg:gap-4">
                <label className="relative block min-w-0">
                  <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-cyan-700" />
                  <input
                    value={templateSearch}
                    onChange={(event) => setTemplateSearch(event.target.value)}
                    placeholder="Search checklist, task or department"
                    className="w-full min-w-0 rounded-2xl border border-slate-200 bg-white py-4 pl-12 pr-5 text-slate-950 outline-none placeholder:text-slate-400 focus:border-cyan-300"
                  />
                </label>
                <select
                  value={templateDepartmentFilter}
                  onChange={(event) => setTemplateDepartmentFilter(event.target.value)}
                  className="w-full min-w-0 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-slate-950 outline-none focus:border-cyan-300"
                >
                  <option value="All">All departments</option>
                  {yachtDepartments.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
                <select
                  value={templateFrequencyFilter}
                  onChange={(event) => setTemplateFrequencyFilter(event.target.value)}
                  className="w-full min-w-0 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-slate-950 outline-none focus:border-cyan-300"
                >
                  <option value="All">All frequencies</option>
                  {checklistFrequencies
                    .filter((item) => item !== "Template default")
                    .map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                </select>
              </div>

              <div className="mt-5 grid gap-3 md:grid-cols-3">
                <WorkflowCard
                  icon={<ShieldAlert />}
                  title="Critical checks"
                  text="Safety, machinery and departure routines stay visible before assignment."
                />
                <WorkflowCard
                  icon={<Camera />}
                  title="Proof ready"
                  text="Crew can attach before and after photos from the task portal."
                />
                <WorkflowCard
                  icon={<TimerReset />}
                  title="Recurring rhythm"
                  text="Daily, weekly, voyage and seasonal routines can be scheduled cleanly."
                />
              </div>

              <div className="mt-5 flex flex-wrap gap-3 text-xs font-black uppercase tracking-[0.14em]">
                <span className="rounded-full border border-slate-200 bg-white px-4 py-2 text-slate-500">
                  {visibleTemplates.length} visible
                </span>
                <span className="rounded-full border border-cyan-200 bg-cyan-50 px-4 py-2 text-cyan-800">
                  {selectedTemplates.length} selected
                </span>
                <span className="rounded-full border border-slate-200 bg-white px-4 py-2 text-slate-500">
                  {availableTemplates.length} authorized
                </span>
              </div>

              <div className="mt-6 grid min-w-0 gap-4 sm:mt-8 md:grid-cols-2 2xl:grid-cols-3">
                {visibleTemplates.map((template) => {
                  const selected = selectedTemplates.includes(template.id);
                  const authorized = authorizedTemplateIds.has(template.id);
                  const taskPanelOpen = expandedTemplateTasks.includes(template.id);
                  const assignmentTasks = getTemplateAssignmentTasks(template);
                  const trimmedTasks = assignmentTasks.map((task) => task.trim()).filter(Boolean);

                  return (
                    <article
                      key={template.id}
                      className={`bd-checklist-template-card min-w-0 rounded-[24px] border p-4 text-left transition sm:rounded-[28px] sm:p-5 ${
                        selected
                          ? "border-cyan-400 bg-cyan-50 shadow-[0_18px_50px_rgba(8,145,178,0.12)]"
                          : "border-slate-200 bg-white hover:border-cyan-300 hover:shadow-xl hover:shadow-cyan-950/10"
                      }`}
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => toggleTemplate(template.id)}
                            disabled={!authorized}
                            className={`bd-focus mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
                              selected
                                ? "border-cyan-600 bg-cyan-600 text-white shadow-lg shadow-cyan-700/20"
                                : authorized
                                  ? "border-slate-300 bg-white text-slate-300 hover:border-cyan-300 hover:text-cyan-700"
                                  : "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-300"
                            }`}
                            aria-pressed={selected}
                            title={selected ? "Remove from assignment" : "Select checklist"}
                          >
                            {selected ? <CheckCircle className="h-5 w-5" /> : <ClipboardList className="h-4 w-4" />}
                          </button>

                          <div className="min-w-0">
                            <p className="text-xs font-black uppercase tracking-[0.16em] text-cyan-700">
                              {template.department} · {template.type}
                            </p>
                            <h3 className="mt-2 break-words text-xl font-black text-slate-950 sm:text-2xl">{template.title}</h3>
                          </div>
                        </div>

                        <span className="w-fit rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-black uppercase tracking-[0.12em] text-slate-500">
                          {authorized ? template.frequency : "Locked"}
                        </span>
                      </div>

                      <p className="mt-4 text-sm leading-6 text-slate-500">{template.summary}</p>

                      {!authorized && (
                        <p className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold leading-5 text-slate-600">
                          Visible in the professional library, but outside your current assignment authority.
                        </p>
                      )}

                      <button
                        type="button"
                        onClick={() => toggleTemplate(template.id)}
                        disabled={!authorized}
                        className={`bd-focus mt-4 flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-black transition ${
                          selected
                            ? "bg-cyan-700 text-white shadow-lg shadow-cyan-700/20 hover:bg-cyan-800"
                            : authorized
                              ? "border border-slate-200 bg-white text-slate-700 hover:border-cyan-300 hover:bg-cyan-50 hover:text-cyan-800"
                              : "cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400"
                        }`}
                        aria-pressed={selected}
                      >
                        {selected ? <CheckCircle className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                        {selected ? "Selected" : authorized ? "Add to assignment" : "Outside authority"}
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleTemplateTaskPanel(template.id)}
                        className="bd-focus mt-4 inline-flex w-full items-center justify-between gap-3 rounded-2xl border border-cyan-100 bg-white px-3.5 py-2.5 text-[11px] font-black uppercase tracking-[0.12em] text-slate-700 shadow-sm transition hover:border-cyan-300 hover:bg-cyan-50 hover:text-cyan-800 sm:w-auto sm:justify-start sm:rounded-full sm:py-2"
                        aria-expanded={taskPanelOpen}
                      >
                        <span>{trimmedTasks.length} tasks</span>
                        <span className="text-cyan-700">{taskPanelOpen ? "Close" : "Review"}</span>
                        <ChevronDown className={`h-4 w-4 transition ${taskPanelOpen ? "rotate-180" : ""}`} />
                      </button>

                      {taskPanelOpen && (
                        <div className="mt-5 rounded-3xl border border-cyan-100 bg-[#f8fcfd] p-3 shadow-inner shadow-cyan-950/5 sm:p-4">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="text-xs font-black uppercase tracking-[0.16em] text-cyan-800">
                              Assignment tasks
                            </p>
                            <button
                              type="button"
                              onClick={() => resetTemplateTasks(template.id)}
                              className="bd-focus rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-500 transition hover:border-cyan-300 hover:text-cyan-800"
                            >
                              Reset
                            </button>
                          </div>

                          <div className="mt-4 space-y-2.5">
                            {assignmentTasks.map((task, index) => (
                              <div key={`${template.id}-${index}`} className="flex items-center gap-2">
                                <input
                                  value={task}
                                  onChange={(event) =>
                                    updateTemplateTask(template.id, template.tasks, index, event.target.value)
                                  }
                                  className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 outline-none transition focus:border-cyan-300 focus:ring-4 focus:ring-cyan-500/10"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeTemplateTask(template.id, template.tasks, index)}
                                  className="bd-focus flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-rose-100 bg-white text-[#b9423b] transition hover:border-rose-200 hover:bg-rose-50"
                                  title="Remove task"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </div>
                            ))}

                            {assignmentTasks.length === 0 && (
                              <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-500">
                                Add at least one task before assigning this checklist.
                              </div>
                            )}
                          </div>

                          <div className="mt-4 flex gap-2">
                            <input
                              value={newTemplateTasks[template.id] || ""}
                              onChange={(event) =>
                                setNewTemplateTasks((current) => ({
                                  ...current,
                                  [template.id]: event.target.value,
                                }))
                              }
                              onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                  event.preventDefault();
                                  addTemplateTask(template.id, template.tasks);
                                }
                              }}
                              placeholder="New task"
                              className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-cyan-300 focus:ring-4 focus:ring-cyan-500/10"
                            />
                            <button
                              type="button"
                              onClick={() => addTemplateTask(template.id, template.tasks)}
                              className="bd-focus flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-950 text-white shadow-lg shadow-slate-950/12 transition hover:bg-cyan-800"
                              title="Add task"
                            >
                              <Plus className="h-5 w-5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}

                {visibleTemplates.length === 0 && (
                  <div className="rounded-[28px] border border-slate-200 bg-white p-6 text-slate-500">
                    No checklist matches this filter or your current hierarchy authority.
                  </div>
                )}
              </div>
            </div>
            )}
            */}
          </div>
        </div>
        )}

        {isChecklistSystem && checklistSection === "monitor" && (
          <section className="bd-app-card rounded-[34px] border border-slate-200 bg-white/90 p-5 shadow-2xl shadow-cyan-950/8 sm:rounded-[44px] sm:p-8">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="font-black uppercase tracking-[0.18em] text-cyan-700">
                  Sent Checklist Status
                </p>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500 sm:text-base">
                  Review every checklist sent to crew, completion percentage, due status, proof photos and captain notes.
                </p>
              </div>
              <button
                onClick={() => loadData()}
                className="bd-focus inline-flex items-center justify-center gap-3 rounded-2xl border border-cyan-200 bg-cyan-50 px-5 py-3 font-black text-cyan-900 transition hover:border-cyan-300 hover:bg-cyan-100"
              >
                <RefreshCcw className="h-5 w-5" />
                Refresh
              </button>
            </div>

            <div className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              <MonitorMetric title="Open checklists" value={checklistInsights.openChecklists} icon={<ClipboardList />} tone="neutral" />
              <MonitorMetric title="Completed" value={checklistInsights.completedChecklists} icon={<CheckCircle />} tone="green" />
              <MonitorMetric title="Due soon" value={checklistInsights.dueSoon} icon={<AlertTriangle />} tone="amber" />
              <MonitorMetric title="Proof records" value={checklistInsights.proofItems} icon={<Camera />} tone="blue" />
            </div>

            <div className="mt-8 grid gap-4">
              {monitorChecklists.map((item) => {
                const progress = getChecklistProgress(item);
                const tasks = item.yacht_checklist_items || [];
                const expanded = expandedProgress.includes(item.id);
                const crewName = getAssignedCrewLabel(item);
                const dueStatus = getChecklistDueStatus(item);
                const proofCount = tasks.filter((task: any) => getTaskPhoto(task, "before") || getTaskPhoto(task, "after")).length;

                return (
                  <article
                    key={item.id}
                    className="overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-sm transition hover:border-cyan-200 hover:shadow-xl hover:shadow-cyan-950/8"
                  >
                    <button
                      type="button"
                      onClick={() => toggleProgressCard(item.id)}
                      className="bd-focus block w-full p-5 text-left sm:p-6"
                      aria-expanded={expanded}
                    >
                      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_220px] xl:items-center">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-[0.14em] ${getStatusBadgeClass(item.status)}`}>
                              {item.status === "completed" ? "Completed" : "Open"}
                            </span>
                            <span className={`rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-[0.14em] ${dueStatus.className}`}>
                              {dueStatus.label}
                            </span>
                            <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-black uppercase tracking-[0.14em] text-slate-500">
                              {proofCount} proof
                            </span>
                          </div>
                          <h3 className="mt-3 break-words text-2xl font-black text-slate-950">
                            {item.title || "Checklist"}
                          </h3>
                          <p className="mt-2 text-sm font-semibold text-cyan-800">
                            {item.department || "Yacht"} · {item.checklist_type || "Checklist"} · {getChecklistFrequency(item) || "One-time"}
                          </p>
                          <p className="mt-3 flex flex-wrap items-center gap-2 text-sm font-bold text-slate-600">
                            <UserRound className="h-4 w-4 text-cyan-700" />
                            {crewName}
                            <span className="text-slate-300">/</span>
                            Sent {item.created_at ? formatDateTime(item.created_at) : "-"}
                          </p>
                        </div>

                        <div className="rounded-3xl border border-cyan-100 bg-[#f4fbfd] p-4">
                          <div className="flex items-center justify-between text-sm font-black text-slate-950">
                            <span>{progress.done}/{progress.total}</span>
                            <span>{progress.percent}%</span>
                          </div>
                          <div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-[linear-gradient(90deg,#0e7490,#22d3ee)] transition-all"
                              style={{ width: `${progress.percent}%` }}
                            />
                          </div>
                          <p className="mt-3 text-xs font-bold uppercase tracking-[0.14em] text-slate-500">
                            {expanded ? "Hide task details" : "View task details"}
                          </p>
                        </div>
                      </div>
                    </button>

                    {expanded && (
                      <div className="border-t border-slate-100 bg-slate-50/60 px-5 pb-5 sm:px-6 sm:pb-6">
                        {getChecklistNote(item) && (
                          <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-slate-700">
                            Captain note: {getChecklistNote(item)}
                          </div>
                        )}

                        <div className="mt-5 grid gap-3">
                          {tasks.map((task: any) => {
                            const beforePhoto = getTaskPhoto(task, "before");
                            const afterPhoto = getTaskPhoto(task, "after");

                            return (
                              <div
                                key={task.id}
                                className={`rounded-2xl border p-4 ${
                                  task.completed
                                    ? "border-emerald-200 bg-emerald-50"
                                    : "border-slate-200 bg-white"
                                }`}
                              >
                                <div className="flex items-start gap-3">
                                  <div
                                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                                      task.completed
                                        ? "border-emerald-500 bg-emerald-500 text-white"
                                        : "border-slate-300 bg-white text-slate-300"
                                    }`}
                                  >
                                    {task.completed && <CheckCircle className="h-5 w-5" />}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="font-semibold text-slate-700">{task.task_text}</p>
                                    {task.completed && (
                                      <p className="mt-1 text-xs font-semibold text-slate-500">
                                        Done by {task.completed_by || crewName}
                                        {task.completed_at ? ` · ${formatDateTime(task.completed_at)}` : ""}
                                      </p>
                                    )}
                                    {(beforePhoto || afterPhoto) && (
                                      <div className="mt-3 flex flex-wrap gap-2">
                                        <TaskPhotoPreview label="Before" url={beforePhoto} onOpen={setPhotoPreview} />
                                        <TaskPhotoPreview label="After" url={afterPhoto} onOpen={setPhotoPreview} />
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}

              {monitorChecklists.length === 0 && (
                <div className="rounded-[28px] border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                  <p className="text-xl font-black text-slate-950">No checklist has been sent yet.</p>
                  <p className="mt-2 text-slate-500">Create and send one from the first section.</p>
                </div>
              )}
            </div>
          </section>
        )}

        {isChecklistSystem && checklistSection === "archive" && (
          <section className="bd-app-card min-w-0 overflow-hidden rounded-[34px] border border-slate-200 bg-white/90 shadow-2xl shadow-cyan-950/8 sm:rounded-[44px]">
            <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-8">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.16em] text-cyan-700">
                  Archive
                </p>
                <h2 className="mt-1 text-3xl font-black text-slate-950">
                  Checklist records
                </h2>
              </div>
              <button
                type="button"
                onClick={downloadChecklistArchivePdf}
                className="bd-focus inline-flex w-full items-center justify-center gap-3 rounded-2xl bg-[#5fd3e5] px-5 py-4 text-base font-black text-[#031923] shadow-lg shadow-cyan-700/16 transition hover:bg-[#84e6f3] sm:w-auto"
              >
                <Download className="h-5 w-5" />
                Download PDF Archive
              </button>
            </div>

            <div className="p-5 sm:p-8">
              <div className="max-h-[640px] space-y-3 overflow-y-auto pr-2">
                  {checklistRecords.map((item) => {
                    const progress = getChecklistProgress(item);
                    const tasks = item.yacht_checklist_items || [];
                    const proofCount = tasks.filter((task: any) => getTaskPhoto(task, "before") || getTaskPhoto(task, "after")).length;
                    const expanded = expandedProgress.includes(item.id);
                    const crewName = getAssignedCrewLabel(item);

                    return (
                      <article
                        key={item.id}
                        className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:border-cyan-200"
                      >
                        <button
                          type="button"
                          onClick={() => toggleProgressCard(item.id)}
                          className="bd-focus block w-full p-4 text-left sm:p-5"
                          aria-expanded={expanded}
                        >
                          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                            <div className="min-w-0">
                              <h4 className="break-words text-xl font-black text-slate-950">
                                {item.title || "Checklist"}
                              </h4>
                              <p className="mt-1 text-sm font-semibold text-cyan-800">
                                {crewName} · {item.department || "Yacht"} · {formatDateTime(item.created_at)}
                              </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <span className={`rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-[0.12em] ${getStatusBadgeClass(item.status)}`}>
                                {item.status === "completed" ? "Completed" : "Open"}
                              </span>
                              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-black uppercase tracking-[0.12em] text-slate-500">
                                {progress.percent}% done
                              </span>
                              <span className="rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1 text-[11px] font-black uppercase tracking-[0.12em] text-cyan-900">
                                {proofCount} proof
                              </span>
                              <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-black uppercase tracking-[0.12em] text-slate-500">
                                {expanded ? "Hide details" : "View details"}
                              </span>
                            </div>
                          </div>
                        </button>

                        {expanded && (
                          <div className="border-t border-slate-100 bg-slate-50/60 px-4 pb-4 sm:px-5 sm:pb-5">
                            <div className="mt-4 flex justify-end">
                              <button
                                type="button"
                                onClick={() => downloadArchivedChecklistPdf(item)}
                                disabled={checklistPdfAction === `archive-${item.id}`}
                                className="bd-focus inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-200 bg-white px-4 py-3 text-sm font-black text-cyan-900 transition hover:border-cyan-300 hover:bg-cyan-50 disabled:opacity-60"
                              >
                                {checklistPdfAction === `archive-${item.id}` ? (
                                  <RefreshCcw className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Download className="h-4 w-4" />
                                )}
                                Download PDF
                              </button>
                            </div>
                            {getChecklistNote(item) && (
                              <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-slate-700">
                                Captain note: {getChecklistNote(item)}
                              </div>
                            )}

                            <div className="mt-4 grid gap-3">
                              {tasks.map((task: any) => {
                                const beforePhoto = getTaskPhoto(task, "before");
                                const afterPhoto = getTaskPhoto(task, "after");

                                return (
                                  <div
                                    key={task.id}
                                    className={`rounded-2xl border p-4 ${
                                      task.completed
                                        ? "border-emerald-200 bg-emerald-50"
                                        : "border-slate-200 bg-white"
                                    }`}
                                  >
                                    <div className="flex items-start gap-3">
                                      <div
                                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                                          task.completed
                                            ? "border-emerald-500 bg-emerald-500 text-white"
                                            : "border-slate-300 bg-white text-slate-300"
                                        }`}
                                      >
                                        {task.completed && <CheckCircle className="h-5 w-5" />}
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <p className="break-words font-semibold text-slate-700">{task.task_text}</p>
                                        {task.completed && (
                                          <p className="mt-1 text-xs font-semibold text-slate-500">
                                            Done by {task.completed_by || crewName}
                                            {task.completed_at ? ` · ${formatDateTime(task.completed_at)}` : ""}
                                          </p>
                                        )}
                                        {(beforePhoto || afterPhoto) && (
                                          <div className="mt-3 flex flex-wrap gap-2">
                                            <TaskPhotoPreview label="Before" url={beforePhoto} onOpen={setPhotoPreview} />
                                            <TaskPhotoPreview label="After" url={afterPhoto} onOpen={setPhotoPreview} />
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}

                  {checklistRecords.length === 0 && (
                    <div className="rounded-[28px] border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                      <FileText className="mx-auto h-10 w-10 text-cyan-700" />
                      <p className="mt-3 text-xl font-black text-slate-950">No archived checklist records yet.</p>
                      <p className="mt-2 text-slate-500">Sent checklists will appear here for 6 months.</p>
                    </div>
                  )}
              </div>
            </div>
          </section>
        )}
      </div>

      {photoPreview ? (
        <AccessibleImageLightbox
          source={photoPreview.url}
          imageAlt={`${photoPreview.label} task photo`}
          dialogLabel={`Task photo: ${photoPreview.label}`}
          closeLabel="Close photo preview"
          onClose={() => setPhotoPreview(null)}
        />
      ) : null}
    </main>
  );
}

function ActivityIcon() {
  return (
    <span className="relative flex h-5 w-5 items-center justify-center">
      <span className="absolute h-5 w-5 rounded-full border-2 border-current opacity-30" />
      <span className="h-2.5 w-2.5 rounded-full bg-current" />
    </span>
  );
}

function CrewCommandSectionButton({
  id,
  controls,
  active,
  icon,
  title,
  text,
  meta,
  onClick,
}: {
  id: string;
  controls: string;
  active: boolean;
  icon: ReactNode;
  title: string;
  text: string;
  meta: string;
  onClick: () => void;
}) {
  return (
    <button
      id={id}
      type="button"
      role="tab"
      aria-selected={active}
      aria-controls={controls}
      onClick={onClick}
      className={`bd-focus min-h-40 rounded-[26px] p-4 text-left transition sm:p-5 ${
        active
          ? "border-2 border-cyan-500 bg-white text-slate-950 shadow-lg shadow-cyan-950/10"
          : "border border-slate-200 bg-white text-slate-800 hover:-translate-y-0.5 hover:border-cyan-300 hover:bg-cyan-50"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
          active ? "bg-cyan-700 text-white" : "bg-cyan-50 text-cyan-800"
        }`}>
          {icon}
        </span>
        <span className={`rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-[0.12em] ${
          active ? "border border-cyan-200 bg-cyan-50 text-cyan-900" : "bg-slate-100 text-slate-500"
        }`}>
          {meta}
        </span>
      </div>
      <h2 className="mt-4 text-xl font-black">{title}</h2>
      <p className="mt-2 text-sm leading-6 text-slate-500">{text}</p>
    </button>
  );
}

function CommandCount({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "amber" | "emerald";
}) {
  return (
    <div className={`rounded-2xl border px-4 py-3 ${
      tone === "emerald"
        ? "border-emerald-200 bg-emerald-50 text-emerald-950"
        : "border-amber-200 bg-amber-50 text-amber-950"
    }`}>
      <p className="text-[10px] font-black uppercase tracking-[0.12em] opacity-70">{label}</p>
      <p className="mt-1 text-2xl font-black tabular-nums">{value}</p>
    </div>
  );
}

function ChecklistSectionButton({
  active,
  icon,
  title,
  text,
  meta,
  onClick,
}: {
  active: boolean;
  icon: ReactNode;
  title: string;
  text: string;
  meta: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`bd-focus rounded-[26px] p-4 text-left transition ${
        active
          ? "border-2 border-cyan-500 bg-white text-slate-950 shadow-lg shadow-cyan-950/8"
          : "border border-slate-200 bg-white text-slate-800 hover:border-cyan-300 hover:bg-cyan-50"
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
          active ? "bg-cyan-700 text-white" : "bg-cyan-50 text-cyan-800"
        }`}>
          {icon}
        </span>
        <span className={`rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-[0.14em] ${
          active ? "border border-cyan-200 bg-cyan-50 text-cyan-900" : "bg-slate-100 text-slate-500"
        }`}>
          {meta}
        </span>
      </div>
      <h3 className="mt-4 text-xl font-black">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-slate-500">
        {text}
      </p>
    </button>
  );
}

function MonitorMetric({
  title,
  value,
  icon,
  tone,
}: {
  title: string;
  value: ReactNode;
  icon: ReactNode;
  tone: "neutral" | "green" | "amber" | "blue";
}) {
  const toneClass =
    tone === "neutral"
      ? "border-slate-200 bg-[#f4f7f8] text-slate-950"
      : tone === "green"
        ? "border-emerald-200 bg-emerald-50 text-slate-950"
        : tone === "amber"
          ? "border-amber-200 bg-amber-50 text-slate-950"
          : "border-cyan-200 bg-cyan-50 text-slate-950";

  return (
    <div className={`rounded-2xl border p-3.5 shadow-sm ${toneClass}`}>
      <div className="flex items-center justify-between gap-4">
        <span className="text-cyan-800">{icon}</span>
        <span className="text-2xl font-black">{value}</span>
      </div>
      <p className="mt-2 text-[11px] font-black uppercase tracking-[0.14em] text-slate-500">
        {title}
      </p>
    </div>
  );
}

function normalizeAccountRole(value?: unknown) {
  const role = typeof value === "string" ? value.trim().toLowerCase() : "";
  return ["crew", "captain", "owner", "management"].includes(role) ? role : "";
}

function omitKeys<T extends Record<string, any>>(value: T, keys: string[]) {
  return Object.fromEntries(
    Object.entries(value).filter(([key]) => !keys.includes(key))
  );
}

function isSchemaCacheError(error: any) {
  const message = `${error?.message || ""} ${error?.details || ""} ${error?.hint || ""}`;
  return message.toLowerCase().includes("schema cache");
}

function getChecklistProgress(checklist: any) {
  const tasks = checklist?.yacht_checklist_items || [];
  const total = tasks.length;
  const done = tasks.filter((task: any) => task.completed).length;
  return {
    total,
    done,
    percent: total ? Math.round((done / total) * 100) : 0,
  };
}

function getChecklistArchiveAnchor(checklist: any) {
  if (checklist?.status === "completed") {
    const completedTime = Date.parse(checklist.completed_at || "");
    if (Number.isFinite(completedTime)) return completedTime;

    const latestTaskCompletion = Math.max(
      0,
      ...(checklist.yacht_checklist_items || []).map((task: any) => {
        const taskTime = Date.parse(task.completed_at || "");
        return Number.isFinite(taskTime) ? taskTime : 0;
      })
    );
    if (latestTaskCompletion > 0) return latestTaskCompletion;
  }

  const createdTime = Date.parse(checklist?.created_at || "");
  return Number.isFinite(createdTime) ? createdTime : 0;
}

function isChecklistReadyForArchive(checklist: any) {
  if (checklist?.status !== "completed") return false;
  const anchor = getChecklistArchiveAnchor(checklist);
  return anchor > 0 && Date.now() - anchor >= CHECKLIST_SENT_STATUS_WINDOW_MS;
}

function getStatusBadgeClass(status?: string) {
  return status === "completed"
    ? "bg-emerald-100 text-emerald-800"
    : "bg-cyan-100 text-cyan-900";
}

function getChecklistDueStatus(checklist: any) {
  if (checklist.status === "completed") {
    return {
      label: "Closed",
      className: "bg-emerald-100 text-emerald-800",
    };
  }

  if (!checklist.due_date) {
    return {
      label: "No due date",
      className: "bg-slate-100 text-slate-500",
    };
  }

  const dueTime = new Date(checklist.due_date).getTime();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayTime = today.getTime();
  const twoDays = 1000 * 60 * 60 * 24 * 2;

  if (dueTime < todayTime) {
    return {
      label: "Overdue",
      className: "bg-rose-100 text-rose-800",
    };
  }

  if (dueTime <= todayTime + twoDays) {
    return {
      label: "Due soon",
      className: "bg-amber-100 text-amber-800",
    };
  }

  return {
    label: "On schedule",
    className: "bg-cyan-100 text-cyan-900",
  };
}

function getChecklistFrequency(checklist: any) {
  return checklist?.frequency || checklist?.items?.frequency || "";
}

function getChecklistNote(checklist: any) {
  return checklist?.captain_note || checklist?.items?.captain_note || "";
}

function parseTaskNote(task: any) {
  if (!task?.note) return {};
  if (typeof task.note === "object") return task.note;

  try {
    return JSON.parse(task.note);
  } catch {
    return {};
  }
}

function getTaskPhoto(task: any, type: "before" | "after") {
  const note = parseTaskNote(task);
  return (
    task?.[`${type}_photo_url`] ||
    note?.[`${type}_photo_url`] ||
    note?.photos?.[type] ||
    ""
  );
}

function formatDateTime(value?: string) {
  if (!value) return "";
  return new Date(value).toLocaleString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function TaskPhotoPreview({
  label,
  url,
  onOpen,
}: {
  label: string;
  url?: string;
  onOpen: (photo: { label: string; url: string }) => void;
}) {
  if (!url) return null;

  return (
    <button
      type="button"
      onClick={() => onOpen({ label, url })}
      className="group relative h-24 w-24 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-left transition hover:border-cyan-300 hover:shadow-lg hover:shadow-cyan-950/10"
      title={`Open ${label.toLowerCase()} proof photo`}
    >
      <img
        src={url}
        alt={`${label} task photo`}
        className="h-full w-full object-contain p-1 transition group-hover:scale-[1.02]"
      />
      <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-slate-950/78 text-white shadow-sm">
        <Camera className="h-3.5 w-3.5" />
        <span className="sr-only">{label} proof photo</span>
      </span>
    </button>
  );
}

function CrewDetail({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex items-center gap-2 text-cyan-700">
        {icon}
        <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-500">
          {label}
        </p>
      </div>
      <p data-i18n-ignore className="mt-2 break-words text-sm font-bold text-slate-950">
        {value}
      </p>
    </div>
  );
}
