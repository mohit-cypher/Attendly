export const ACTIONS = {
  employee_created: ["Employee created", "account"], employee_updated: ["Employee details updated", "account"], employee_activated: ["Employee activated", "account"],
  employee_deactivated: ["Employee deactivated", "account"], employee_removed: ["Employee permanently removed", "account"], role_changed: ["Role changed", "account"],
  pin_reset: ["PIN reset", "account"], password_reset: ["Password reset by admin", "account"],
  attendance_corrected: ["Attendance manually corrected", "attendance"],
  device_registered: ["Device registered", "device"], device_revoked: ["Device revoked", "device"], device_request_approved: ["Device change approved", "device"], device_request_rejected: ["Device change rejected", "device"],
  leave_approved: ["Leave approved", "leave"], leave_rejected: ["Leave rejected", "leave"], leave_cancelled: ["Leave cancelled", "leave"],
  holiday_added: ["Holiday added", "settings"], holiday_removed: ["Holiday removed", "settings"], settings_changed: ["Settings changed", "settings"], announcement_posted: ["Announcement posted", "settings"],
  wrong_pin: ["Wrong PIN entered", "security"], pin_locked: ["PIN locked for 15 minutes", "security"], unregistered_device_attempt: ["Attempt from unregistered device", "security"],
  outside_radius: ["Check-in attempt outside office radius", "security"], location_invalid: ["Missing or invalid location", "security"], location_accuracy: ["GPS accuracy too low", "security"],
};
export const CATS = [["all", "All activity"], ["account", "Employees & accounts"], ["attendance", "Attendance"], ["device", "Devices"], ["leave", "Leave"], ["settings", "Settings"], ["security", "Security"]];
export const actionLabel = (a) => ACTIONS[a]?.[0] || a;
export const actionCat = (a) => ACTIONS[a]?.[1] || "other";
export const FAIL_ACTIONS = ["outside_radius", "location_invalid", "location_accuracy"];

export function describe(row) {
  const d = row.detail || {};
  switch (row.action) {
    case "outside_radius": return `${d.distance_m} m from the office (limit ${d.radius_m} m)`;
    case "location_accuracy": return `GPS accuracy ${d.accuracy_m} m`;
    case "wrong_pin": return `Attempt ${d.attempt}`;
    case "attendance_corrected": return `${d.day}${d.change ? " (record removed)" : ""}. Reason: ${d.reason}`;
    case "settings_changed": return `Changed: ${(d.fields || []).join(", ")}`;
    case "holiday_added": case "holiday_removed": return `${d.name} (${d.day})`;
    case "announcement_posted": return d.title;
    case "device_revoked": return d.reason || "";
    case "leave_approved": case "leave_rejected": case "leave_cancelled": return `${d.type} leave, ${d.from} to ${d.to}`;
    case "employee_created": return `${d.name} (${d.code}), ${d.role}`;
    case "employee_updated": return `${d.name} (${d.code})${d.fields ? ": " + d.fields.join(", ") : ""}`;
    case "employee_activated": case "employee_deactivated": case "employee_removed": case "pin_reset": case "password_reset": case "role_changed": return `${d.name} (${d.code})`;
    default: return "";
  }
}

export const DEVICE_ERR = {
  device: "This is not your registered phone.", no_device: "No phone is registered yet.", outside: "You are outside the office radius.", location: "Location is unavailable.",
  accuracy: "GPS signal is too weak. Move near a window or outdoors and try again.", pin: "Wrong PIN.", locked: "Too many wrong PINs. Try again in 15 minutes.", nopin: "No PIN is set. Ask your admin.",
  duplicate_checkin: "You have already checked in today.", already_checked_out: "You have already checked out today.", no_open_checkin: "You have not checked in today.",
  inactive: "Your account is inactive.", already_registered: "A phone is already registered. Request a device change.", auth: "Please sign in again.", input: "Something was wrong with the request.", server: "Server error. Try again.",
};

export const STAFF_DOMAIN = "@staff.attendly.app";
export const realEmail = (e) => (e && !e.endsWith(STAFF_DOMAIN) ? e : "");
export const loginName = (p) => (p?.email && p.email.endsWith(STAFF_DOMAIN) ? p.emp_code : p?.email || "");
