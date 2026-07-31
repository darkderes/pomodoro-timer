/**
 * AuraFocus - Storage Manager
 * Encapsulates LocalStorage data persistence for settings, tasks, notes, and session logs.
 */

const STORAGE_KEYS = {
  SETTINGS: 'aurafocus_settings',
  TASKS: 'aurafocus_tasks',
  NOTES: 'aurafocus_notes',
  SESSIONS: 'aurafocus_sessions',
  ACTIVE_TASK_ID: 'aurafocus_active_task_id'
};

const DEFAULT_SETTINGS = {
  workDuration: 25,
  shortBreakDuration: 5,
  longBreakDuration: 15,
  longBreakInterval: 4,
  autoStartBreaks: false,
  autoStartPomodoros: false,
  soundVolume: 0.7,
  ambientVolume: 0.5,
  theme: 'nordic',
  chimeSound: 'zen_bowl'
};

const StorageManager = {
  getSettings() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      return data ? { ...DEFAULT_SETTINGS, ...JSON.parse(data) } : { ...DEFAULT_SETTINGS };
    } catch (e) {
      console.warn('StorageManager: Error loading settings', e);
      return { ...DEFAULT_SETTINGS };
    }
  },

  saveSettings(settings) {
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    } catch (e) {
      console.error('StorageManager: Error saving settings', e);
    }
  },

  getTasks() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.TASKS);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.warn('StorageManager: Error loading tasks', e);
      return [];
    }
  },

  saveTasks(tasks) {
    try {
      localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
    } catch (e) {
      console.error('StorageManager: Error saving tasks', e);
    }
  },

  getActiveTaskId() {
    return localStorage.getItem(STORAGE_KEYS.ACTIVE_TASK_ID) || null;
  },

  setActiveTaskId(id) {
    if (id) {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_TASK_ID, id);
    } else {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_TASK_ID);
    }
  },

  getNotes() {
    try {
      return localStorage.getItem(STORAGE_KEYS.NOTES) || '';
    } catch (e) {
      return '';
    }
  },

  saveNotes(notes) {
    try {
      localStorage.setItem(STORAGE_KEYS.NOTES, notes);
    } catch (e) {
      console.error('StorageManager: Error saving notes', e);
    }
  },

  getSessions() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.SESSIONS);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.warn('StorageManager: Error loading sessions', e);
      return [];
    }
  },

  addSession(session) {
    try {
      const sessions = this.getSessions();
      const newSession = {
        id: 'sess_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
        timestamp: Date.now(),
        dateStr: new Date().toISOString().split('T')[0], // YYYY-MM-DD
        ...session
      };
      sessions.push(newSession);
      localStorage.setItem(STORAGE_KEYS.SESSIONS, JSON.stringify(sessions));
      return newSession;
    } catch (e) {
      console.error('StorageManager: Error adding session', e);
    }
  },

  getStats() {
    const sessions = this.getSessions();
    const todayStr = new Date().toISOString().split('T')[0];
    
    // Total focus minutes today (work sessions only)
    const todayWorkSessions = sessions.filter(s => s.dateStr === todayStr && s.type === 'work');
    const todayMinutes = todayWorkSessions.reduce((acc, s) => acc + (s.durationMinutes || 0), 0);

    // Total work sessions overall
    const totalWorkSessions = sessions.filter(s => s.type === 'work');
    const totalMinutes = totalWorkSessions.reduce((acc, s) => acc + (s.durationMinutes || 0), 0);

    // Calculate streak of consecutive days with at least 1 work session
    const uniqueDates = [...new Set(totalWorkSessions.map(s => s.dateStr))].sort().reverse();
    let streak = 0;
    let checkDate = new Date();
    
    const checkDateStr = (d) => d.toISOString().split('T')[0];
    
    if (uniqueDates.includes(checkDateStr(checkDate))) {
      streak++;
      checkDate.setDate(checkDate.getDate() - 1);
      while (uniqueDates.includes(checkDateStr(checkDate))) {
        streak++;
        checkDate.setDate(checkDate.getDate() - 1);
      }
    } else {
      checkDate.setDate(checkDate.getDate() - 1);
      if (uniqueDates.includes(checkDateStr(checkDate))) {
        streak++;
        checkDate.setDate(checkDate.getDate() - 1);
        while (uniqueDates.includes(checkDateStr(checkDate))) {
          streak++;
          checkDate.setDate(checkDate.getDate() - 1);
        }
      }
    }

    // Daily distribution for the last 7 days
    const last7Days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const ds = d.toISOString().split('T')[0];
      const daySessions = sessions.filter(s => s.dateStr === ds && s.type === 'work');
      const mins = daySessions.reduce((acc, s) => acc + (s.durationMinutes || 0), 0);
      const dayLabel = d.toLocaleDateString('es-ES', { weekday: 'short' });
      last7Days.push({ dateStr: ds, dayLabel, minutes: mins, count: daySessions.length });
    }

    return {
      todayMinutes,
      todayCount: todayWorkSessions.length,
      totalMinutes,
      totalCount: totalWorkSessions.length,
      streak,
      last7Days
    };
  }
};

window.StorageManager = StorageManager;
