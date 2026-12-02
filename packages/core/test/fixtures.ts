import bill from "../../../fixtures/model/brightwater-bill.json";
import newBank from "../../../fixtures/model/brightwater-new-bank.json";
import reminder from "../../../fixtures/model/brightwater-reminder.json";
import harbor from "../../../fixtures/model/harbor-dental.json";
import lakeside from "../../../fixtures/model/lakeside-invoice.json";
import { LETTERS } from "./letters.ts";

export const FIXTURES = [
  { name: "brightwater-bill", file: bill, text: LETTERS["brightwater-bill"] },
  { name: "brightwater-new-bank", file: newBank, text: LETTERS["brightwater-new-bank"] },
  { name: "brightwater-reminder", file: reminder, text: LETTERS["brightwater-reminder"] },
  { name: "harbor-dental", file: harbor, text: LETTERS["harbor-dental"] },
  { name: "lakeside-invoice", file: lakeside, text: LETTERS["lakeside-invoice"] },
] as const;
