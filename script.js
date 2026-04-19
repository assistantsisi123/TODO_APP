/**
 * To-Do List — vanilla JS with localStorage persistence.
 * Each task: { id: string, text: string, completed: boolean }
 */

const STORAGE_KEY = "todo-app-tasks";
const FILTER_ALL = "all";
const FILTER_PENDING = "pending";
const FILTER_COMPLETED = "completed";

/** Second tap on task text within this window opens edit instead of toggling */
const TEXT_TOGGLE_DELAY_MS = 260;

/** @type {{ id: string, text: string, completed: boolean }[]} */
let tasks = [];
/** Current filter tab */
let currentFilter = FILTER_ALL;

// --- DOM refs (set on DOMContentLoaded) ---
let taskListEl;
let taskInputEl;
let addFormEl;
let statsEl;
let emptyHintEl;
let clearCompletedBtn;
let toastEl;
/** @type {ReturnType<typeof setTimeout> | null} */
let toastHideTimer = null;

/**
 * Load tasks from localStorage into memory.
 * Falls back to [] if missing or invalid JSON.
 */
function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      tasks = [];
      return;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      tasks = [];
      return;
    }
    tasks = parsed.filter(
      (t) =>
        t &&
        typeof t.id === "string" &&
        typeof t.text === "string" &&
        typeof t.completed === "boolean"
    );
  } catch {
    tasks = [];
  }
}

/** Persist current tasks array to localStorage */
function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

/** Generate a unique id (no external deps) */
function createId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/** Shorten task text for add/delete toasts */
function truncateForToast(text, maxLen) {
  const t = text.trim();
  if (t.length <= maxLen) return t;
  return `${t.slice(0, maxLen - 1)}…`;
}

/** Brief on-screen message (add, delete, etc.) */
function showToast(message) {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.setAttribute("aria-hidden", "false");
  toastEl.classList.add("is-visible");
  if (toastHideTimer) clearTimeout(toastHideTimer);
  toastHideTimer = setTimeout(() => {
    toastEl.classList.remove("is-visible");
    toastEl.setAttribute("aria-hidden", "true");
    toastHideTimer = null;
  }, 3200);
}

/**
 * Add a new task from the input value.
 * @param {string} text
 */
function addTask(text) {
  const trimmed = text.trim();
  if (!trimmed) return;

  const task = {
    id: createId(),
    text: trimmed,
    completed: false,
  };
  tasks.unshift(task);
  saveTasks();
  renderTasks();
  const preview = truncateForToast(trimmed, 52);
  showToast(`Task added: “${preview}”`);
}

/**
 * Remove a task by id (after optional exit animation).
 * @param {string} id
 */
function deleteTask(id) {
  const snapshot = tasks.find((t) => t.id === id);
  const preview = snapshot ? truncateForToast(snapshot.text, 52) : "";

  const row = taskListEl.querySelector(`[data-id="${CSS.escape(id)}"]`);
  if (row) {
    row.classList.add("is-removing");
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      row.removeEventListener("transitionend", onEnd);
      tasks = tasks.filter((t) => t.id !== id);
      saveTasks();
      renderTasks();
      showToast(preview ? `Task removed: “${preview}”` : "Task removed.");
    };
    const onEnd = (e) => {
      if (e.target === row && e.propertyName === "opacity") done();
    };
    row.addEventListener("transitionend", onEnd);
    // If transitions are off or unsupported, still remove shortly after paint
    setTimeout(done, 380);
    return;
  }
  tasks = tasks.filter((t) => t.id !== id);
  saveTasks();
  renderTasks();
  showToast(preview ? `Task removed: “${preview}”` : "Task removed.");
}

/**
 * Toggle completed flag for a task.
 * @param {string} id
 */
function toggleCompletion(id) {
  const task = tasks.find((t) => t.id === id);
  if (!task) return;
  task.completed = !task.completed;
  saveTasks();
  renderTasks();
}

/**
 * Update task text (edit).
 * @param {string} id
 * @param {string} newText
 */
function updateTaskText(id, newText) {
  const trimmed = newText.trim();
  if (!trimmed) return;
  const task = tasks.find((t) => t.id === id);
  if (!task) return;
  task.text = trimmed;
  saveTasks();
  renderTasks();
}

/** Clear delayed single-click toggle so edit / navigation does not also flip completion */
function clearTextToggleTimer(textSpan) {
  if (textSpan.__toggleTimer != null) {
    clearTimeout(textSpan.__toggleTimer);
    textSpan.__toggleTimer = null;
  }
}

/**
 * Checkbox or click text to toggle. Two quick clicks on text open edit (no double-toggle).
 * @param {{ id: string }} task
 * @param {HTMLSpanElement} textSpan
 * @param {HTMLDivElement} body
 */
function bindTaskTextClick(task, textSpan, body) {
  textSpan.addEventListener("click", (e) => {
    e.stopPropagation();
    if (textSpan.__toggleTimer != null) {
      clearTextToggleTimer(textSpan);
      beginEdit(task.id, textSpan, body);
      return;
    }
    textSpan.__toggleTimer = setTimeout(() => {
      textSpan.__toggleTimer = null;
      toggleCompletion(task.id);
    }, TEXT_TOGGLE_DELAY_MS);
  });
}

/** Tasks visible for current filter */
function getFilteredTasks() {
  if (currentFilter === FILTER_PENDING) return tasks.filter((t) => !t.completed);
  if (currentFilter === FILTER_COMPLETED) return tasks.filter((t) => t.completed);
  return tasks;
}

/** Rebuild the list DOM from state + update stats and empty state */
function renderTasks() {
  const filtered = getFilteredTasks();

  taskListEl.innerHTML = "";

  filtered.forEach((task, index) => {
    const li = document.createElement("li");
    li.className = `task-item${task.completed ? " completed" : ""}`;
    li.dataset.id = task.id;
    // Subtle stagger for items that appear together (filter change)
    li.style.animationDelay = `${Math.min(index * 0.04, 0.24)}s`;
    if (document.visibilityState === "visible") li.classList.add("is-new");

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "task-check";
    checkbox.checked = task.completed;
    checkbox.setAttribute("aria-label", task.completed ? "Mark as pending" : "Mark as completed");
    checkbox.addEventListener("change", () => toggleCompletion(task.id));

    const body = document.createElement("div");
    body.className = "task-body";

    const textSpan = document.createElement("span");
    textSpan.className = "task-text";
    textSpan.textContent = task.text;
    textSpan.title =
      "Tap once to toggle (short pause) · two quick taps or the pencil to edit";
    bindTaskTextClick(task, textSpan, body);

    body.appendChild(textSpan);

    const actions = document.createElement("div");
    actions.className = "task-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn-icon";
    editBtn.setAttribute("aria-label", "Edit task");
    editBtn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>';
    editBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      clearTextToggleTimer(textSpan);
      beginEdit(task.id, textSpan, body);
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn-icon danger";
    delBtn.setAttribute("aria-label", "Delete task");
    delBtn.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>';
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      clearTextToggleTimer(textSpan);
      deleteTask(task.id);
    });

    actions.append(editBtn, delBtn);
    li.append(checkbox, body, actions);
    taskListEl.appendChild(li);
  });

  const total = tasks.length;
  const completed = tasks.filter((t) => t.completed).length;
  statsEl.innerHTML = `<span><strong>${total}</strong> total</span><span><strong>${completed}</strong> completed</span>`;

  const showEmpty = filtered.length === 0;
  emptyHintEl.classList.toggle("is-visible", showEmpty);
  if (total === 0) {
    emptyHintEl.textContent = "No tasks yet. Add one above.";
  } else if (currentFilter === FILTER_COMPLETED) {
    emptyHintEl.textContent = "No completed tasks in this view.";
  } else if (currentFilter === FILTER_PENDING) {
    emptyHintEl.textContent = "Nothing pending — nice work.";
  } else {
    emptyHintEl.textContent = "No tasks match this filter.";
  }

  clearCompletedBtn.disabled = completed === 0;
}

/**
 * Inline edit: replace label with input, save on blur/Enter, cancel on Escape.
 */
function beginEdit(id, textSpan, bodyEl) {
  clearTextToggleTimer(textSpan);
  const task = tasks.find((t) => t.id === id);
  if (!task) return;

  const input = document.createElement("input");
  input.type = "text";
  input.className = "task-edit-input";
  input.value = task.text;
  input.maxLength = 200;

  textSpan.replaceWith(input);
  input.focus();
  input.select();

  let finished = false;
  const finish = (save) => {
    if (finished) return;
    finished = true;
    input.replaceWith(textSpan);
    if (save) updateTaskText(id, input.value);
    else renderTasks();
  };

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      finish(true);
    }
    if (e.key === "Escape") {
      e.preventDefault();
      finish(false);
    }
  });
  // Defer blur so Enter does not immediately blur-cancel before keydown runs
  requestAnimationFrame(() => {
    input.addEventListener("blur", () => finish(true), { once: true });
  });
}

function setFilter(filter) {
  currentFilter = filter;
  document.querySelectorAll(".filter-btn").forEach((btn) => {
    const isActive = btn.dataset.filter === filter;
    btn.classList.toggle("is-active", isActive);
    btn.setAttribute("aria-selected", String(isActive));
  });
  renderTasks();
}

function clearAllCompleted() {
  const before = tasks.length;
  tasks = tasks.filter((t) => !t.completed);
  if (tasks.length !== before) {
    saveTasks();
    renderTasks();
  }
}

function init() {
  taskListEl = document.getElementById("task-list");
  taskInputEl = document.getElementById("task-input");
  addFormEl = document.getElementById("add-form");
  statsEl = document.getElementById("stats");
  emptyHintEl = document.getElementById("empty-hint");
  clearCompletedBtn = document.getElementById("clear-completed");
  toastEl = document.getElementById("toast");

  loadTasks();

  addFormEl.addEventListener("submit", (e) => {
    e.preventDefault();
    addTask(taskInputEl.value);
    taskInputEl.value = "";
    taskInputEl.focus();
  });

  document.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => setFilter(btn.dataset.filter));
  });

  clearCompletedBtn.addEventListener("click", clearAllCompleted);

  renderTasks();
}

document.addEventListener("DOMContentLoaded", init);
