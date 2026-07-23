export interface SourceItem {
  url: string;
  lastCheckedTimestamp: number;
  pollingInterval: number;
}

export interface MediaPackage {
  id: string;
  fileList: string[];
  groupingTimestamp: number;
  filenameOrder: string[];
}

export interface VideoDraft {
  id: string;
  videoFile: string;
  autoTitle: string;
  thumbnail: string;
  description: string;
  tags: string[];
  packageId: string;
}

export interface UploadRecord {
  id: string;
  youtubeUrl: string;
  status: "pending" | "uploading" | "completed" | "failed";
  errorDetails: string;
  retryCount: number;
  draftId: string;
}
