import { addYacht, listYachts } from "../../lib/yachtWorkspaceServer";

export async function GET(request: Request) {
  return listYachts(request);
}

export async function POST(request: Request) {
  return addYacht(request);
}
