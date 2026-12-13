// Opens the capture sheet's file inputs from anywhere (the empty state has the same buttons).

export const CAMERA_INPUT_ID = "capture-camera";
export const FILE_INPUT_ID = "capture-file";

export function openCamera(): void {
  document.getElementById(CAMERA_INPUT_ID)?.click();
}

export function openFilePicker(): void {
  document.getElementById(FILE_INPUT_ID)?.click();
}
