// ===== DATA LAYER =====
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const STORAGE_KEY = 'studyPlannerData';

function loadData() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : {};
    } catch {
        return {};
    }
}

function saveData(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ===== STATE =====
let timetableData = loadData(); // { "Monday": [{ id, subject, startTime, endTime, color, notes }], ... }
let editingSession = null; // { day, id } when editing
let selectedColor = '#6C5CE7';

// ===== DOM REFS =====
const grid = document.getElementById('timetableGrid');
const modalOverlay = document.getElementById('modalOverlay');
const sessionForm = document.getElementById('sessionForm');
const modalTitle = document.getElementById('modalTitle');
const subjectInput = document.getElementById('subjectInput');
const startTimeInput = document.getElementById('startTime');
const endTimeInput = document.getElementById('endTime');
const notesInput = document.getElementById('notesInput');
const colorPicker = document.getElementById('colorPicker');
const deleteBtn = document.getElementById('deleteSessionBtn');
const clearAllBtn = document.getElementById('clearAllBtn');
const exportBtn = document.getElementById('exportBtn');
const toastEl = document.getElementById('toast');
const subjectSuggestions = document.getElementById('subjectSuggestions');

// ===== INIT =====
document.addEventListener('DOMContentLoaded', () => {
    renderGrid();
    updateStats();
    setupEventListeners();
});

// ===== RENDER GRID =====
function renderGrid() {
    grid.innerHTML = '';
    const todayIndex = getTodayIndex();

    DAYS.forEach((day, index) => {
        const sessions = (timetableData[day] || []).sort((a, b) => a.startTime.localeCompare(b.startTime));
        const isToday = index === todayIndex;

        const col = document.createElement('div');
        col.className = 'day-column';
        col.innerHTML = `
            <div class="day-header${isToday ? ' today' : ''}">
                <div class="day-name">${day.slice(0, 3)}</div>
                <div class="day-count">${sessions.length} session${sessions.length !== 1 ? 's' : ''}</div>
            </div>
            <div class="day-body" data-day="${day}">
                ${sessions.length === 0 ? `
                    <div class="empty-state">
                        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                        <p>No sessions yet</p>
                    </div>
                ` : sessions.map(s => renderSessionCard(s, day)).join('')}
                <button class="add-session-btn" data-day="${day}" title="Add session to ${day}">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                    Add
                </button>
            </div>
        `;
        grid.appendChild(col);
    });
}

function renderSessionCard(session, day) {
    const bgColor = hexToRgba(session.color, 0.12);
    const borderColor = hexToRgba(session.color, 0.25);
    return `
        <div class="session-card" 
             data-id="${session.id}" 
             data-day="${day}"
             style="background: ${bgColor}; border-color: ${borderColor};">
            <div style="position:absolute;left:0;top:0;bottom:0;width:4px;background:${session.color};border-radius:4px 0 0 4px;"></div>
            <div class="session-subject">${escapeHtml(session.subject)}</div>
            <div class="session-time">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                ${formatTime(session.startTime)} – ${formatTime(session.endTime)}
            </div>
            ${session.notes ? `<div class="session-notes">${escapeHtml(session.notes)}</div>` : ''}
        </div>
    `;
}

// ===== MODAL =====
function openModal(day, session = null) {
    editingSession = session ? { day, id: session.id } : null;
    modalTitle.textContent = session ? 'Edit Study Session' : 'Add Study Session';
    deleteBtn.style.display = session ? 'inline-flex' : 'none';

    // Fill form
    subjectInput.value = session ? session.subject : '';
    startTimeInput.value = session ? session.startTime : '09:00';
    endTimeInput.value = session ? session.endTime : '10:00';
    notesInput.value = session ? session.notes || '' : '';
    selectedColor = session ? session.color : '#6C5CE7';

    // Update color picker
    colorPicker.querySelectorAll('.color-dot').forEach(dot => {
        dot.classList.toggle('active', dot.dataset.color === selectedColor);
    });

    // Populate subject suggestions from existing data
    updateSubjectSuggestions();

    // Store the day for saving
    sessionForm.dataset.day = day;

    modalOverlay.classList.add('active');
    setTimeout(() => subjectInput.focus(), 200);
}

function closeModal() {
    modalOverlay.classList.remove('active');
    editingSession = null;
    sessionForm.reset();
}

function updateSubjectSuggestions() {
    const subjects = new Set();
    Object.values(timetableData).forEach(sessions => {
        sessions.forEach(s => subjects.add(s.subject));
    });
    subjectSuggestions.innerHTML = Array.from(subjects)
        .map(s => `<option value="${escapeHtml(s)}">`)
        .join('');
}

// ===== SAVE / DELETE =====
function saveSession(day, sessionObj) {
    if (!timetableData[day]) timetableData[day] = [];

    if (editingSession) {
        // Update existing
        const idx = timetableData[editingSession.day].findIndex(s => s.id === editingSession.id);
        if (idx !== -1) {
            // If day changed, remove from old day
            if (editingSession.day !== day) {
                timetableData[editingSession.day].splice(idx, 1);
                timetableData[day].push(sessionObj);
            } else {
                timetableData[day][idx] = sessionObj;
            }
        }
    } else {
        timetableData[day].push(sessionObj);
    }

    saveData(timetableData);
    renderGrid();
    updateStats();
}

function deleteSession(day, id) {
    if (!timetableData[day]) return;
    timetableData[day] = timetableData[day].filter(s => s.id !== id);
    saveData(timetableData);
    renderGrid();
    updateStats();
}

// ===== STATS =====
function updateStats() {
    let totalSessions = 0;
    let totalMinutes = 0;
    const subjects = new Set();
    const daySessionCounts = {};

    DAYS.forEach(day => {
        const sessions = timetableData[day] || [];
        totalSessions += sessions.length;
        daySessionCounts[day] = sessions.length;

        sessions.forEach(s => {
            subjects.add(s.subject);
            totalMinutes += getMinutesDiff(s.startTime, s.endTime);
        });
    });

    document.getElementById('totalSessions').textContent = totalSessions;
    document.getElementById('totalSubjects').textContent = subjects.size;

    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    document.getElementById('totalHours').textContent = mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;

    // Busiest day
    let busiestDay = '—';
    let maxSessions = 0;
    Object.entries(daySessionCounts).forEach(([day, count]) => {
        if (count > maxSessions) {
            maxSessions = count;
            busiestDay = day.slice(0, 3);
        }
    });
    document.getElementById('busiestDay').textContent = maxSessions > 0 ? busiestDay : '—';
}

// ===== EXPORT =====
function exportTimetable() {
    let text = '📚 WEEKLY STUDY TIMETABLE\n';
    text += '═'.repeat(40) + '\n\n';

    DAYS.forEach(day => {
        const sessions = (timetableData[day] || []).sort((a, b) => a.startTime.localeCompare(b.startTime));
        text += `📅 ${day.toUpperCase()}\n`;
        text += '─'.repeat(30) + '\n';

        if (sessions.length === 0) {
            text += '   (No sessions)\n';
        } else {
            sessions.forEach(s => {
                text += `   ⏰ ${formatTime(s.startTime)} – ${formatTime(s.endTime)}  │  ${s.subject}\n`;
                if (s.notes) text += `      📝 ${s.notes}\n`;
            });
        }
        text += '\n';
    });

    // Download as text file
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'study-timetable.txt';
    a.click();
    URL.revokeObjectURL(url);
    showToast('✅ Timetable exported successfully!');
}

// ===== EVENT LISTENERS =====
function setupEventListeners() {
    // Add session buttons (delegated)
    grid.addEventListener('click', (e) => {
        const addBtn = e.target.closest('.add-session-btn');
        if (addBtn) {
            openModal(addBtn.dataset.day);
            return;
        }

        const card = e.target.closest('.session-card');
        if (card) {
            const day = card.dataset.day;
            const id = card.dataset.id;
            const session = (timetableData[day] || []).find(s => s.id === id);
            if (session) openModal(day, session);
        }
    });

    // Form submit
    sessionForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const day = sessionForm.dataset.day;
        const subject = subjectInput.value.trim();
        const startTime = startTimeInput.value;
        const endTime = endTimeInput.value;
        const notes = notesInput.value.trim();

        if (!subject) {
            showToast('⚠️ Please enter a subject name');
            return;
        }
        if (startTime >= endTime) {
            showToast('⚠️ End time must be after start time');
            return;
        }

        const sessionObj = {
            id: editingSession ? editingSession.id : generateId(),
            subject,
            startTime,
            endTime,
            color: selectedColor,
            notes
        };

        saveSession(day, sessionObj);
        closeModal();
        showToast(editingSession ? '✏️ Session updated!' : '✅ Session added!');
    });

    // Color picker
    colorPicker.addEventListener('click', (e) => {
        const dot = e.target.closest('.color-dot');
        if (!dot) return;
        colorPicker.querySelectorAll('.color-dot').forEach(d => d.classList.remove('active'));
        dot.classList.add('active');
        selectedColor = dot.dataset.color;
    });

    // Delete button
    deleteBtn.addEventListener('click', () => {
        if (editingSession) {
            deleteSession(editingSession.day, editingSession.id);
            closeModal();
            showToast('🗑️ Session deleted');
        }
    });

    // Close modal
    document.getElementById('modalClose').addEventListener('click', closeModal);
    modalOverlay.addEventListener('click', (e) => {
        if (e.target === modalOverlay) closeModal();
    });

    // Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeModal();
    });

    // Clear all
    clearAllBtn.addEventListener('click', () => {
        if (Object.values(timetableData).some(arr => arr.length > 0)) {
            if (confirm('Are you sure you want to clear all study sessions?')) {
                timetableData = {};
                saveData(timetableData);
                renderGrid();
                updateStats();
                showToast('🗑️ All sessions cleared');
            }
        } else {
            showToast('ℹ️ No sessions to clear');
        }
    });

    // Export
    exportBtn.addEventListener('click', exportTimetable);
}

// ===== UTILITIES =====
function getTodayIndex() {
    const jsDay = new Date().getDay(); // 0=Sun
    return jsDay === 0 ? 6 : jsDay - 1; // Convert to 0=Mon
}

function formatTime(time24) {
    const [h, m] = time24.split(':').map(Number);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    return `${h12}:${m.toString().padStart(2, '0')} ${ampm}`;
}

function getMinutesDiff(start, end) {
    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    return (eh * 60 + em) - (sh * 60 + sm);
}

function hexToRgba(hex, alpha) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastEl._timer);
    toastEl._timer = setTimeout(() => {
        toastEl.classList.remove('show');
    }, 2500);
}
