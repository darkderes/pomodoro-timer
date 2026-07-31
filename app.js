/**
 * AuraFocus - Main Application Controller
 * Handles timer countdown, task management, analytics rendering, notes, breathing guide, ambient sounds, and Zen mode.
 */

class AuraFocusApp {
  constructor() {
    // Application State
    this.storage = window.StorageManager;
    this.audio = window.audioEngine;

    this.settings = this.storage.getSettings();
    this.tasks = this.storage.getTasks();
    this.activeTaskId = this.storage.getActiveTaskId();
    this.notes = this.storage.getNotes();

    this.currentMode = 'work'; // 'work' | 'shortBreak' | 'longBreak'
    this.timerState = 'stopped'; // 'stopped' | 'running' | 'paused'
    this.timeLeft = this.settings.workDuration * 60;
    this.totalDuration = this.settings.workDuration * 60;
    this.intervalId = null;
    this.completedWorkCycleCount = 0;

    // Breathing guide state
    this.isBreathingRunning = false;
    this.breathingTimeout = null;

    // Circle Circumference (r=140 => 2 * PI * 140 = 879.6)
    this.CIRCUMFERENCE = 2 * Math.PI * 140;

    // DOM Elements Cache
    this.cacheDOM();
    this.init();
  }

  cacheDOM() {
    this.elements = {
      // Nav & Tabs
      tabBtns: document.querySelectorAll('.tab-btn'),
      tabPanels: document.querySelectorAll('.tab-panel'),
      btnZen: document.getElementById('btn-zen'),
      btnSettings: document.getElementById('btn-settings'),

      // Timer Workspace
      modeBtns: document.querySelectorAll('.mode-btn'),
      progressRing: document.getElementById('timer-progress-ring'),
      timerDisplayText: document.getElementById('timer-display-text'),
      timerSessionLabel: document.getElementById('timer-session-label'),
      btnTimerStart: document.getElementById('btn-timer-start'),
      startBtnLabel: document.getElementById('start-btn-label'),
      btnTimeMinus5: document.getElementById('btn-time-minus5'),
      btnTimePlus5: document.getElementById('btn-time-plus5'),
      btnTimerReset: document.getElementById('btn-timer-reset'),

      // Active Task Banner
      activeTaskName: document.getElementById('active-task-name'),
      btnChangeActiveTask: document.getElementById('btn-change-active-task'),

      // Sidebar Quick Widgets
      quickSoundCards: document.querySelectorAll('.sound-toggle-card'),
      miniTodayMins: document.getElementById('mini-today-mins'),
      miniTodayCount: document.getElementById('mini-today-count'),
      miniStreakCount: document.getElementById('mini-streak-count'),

      // Task Manager
      addTaskForm: document.getElementById('add-task-form'),
      taskTitleInput: document.getElementById('task-title-input'),
      taskPomoInput: document.getElementById('task-pomo-input'),
      taskListContainer: document.getElementById('task-list-container'),

      // Analytics
      statTotalMins: document.getElementById('stat-total-mins'),
      statTotalSessions: document.getElementById('stat-total-sessions'),
      statCurrentStreak: document.getElementById('stat-current-streak'),
      weeklyChartContainer: document.getElementById('weekly-chart-container'),

      // Notes
      notesTextarea: document.getElementById('notes-textarea'),
      notesWordCount: document.getElementById('notes-word-count'),

      // Breathing Guide
      breathingCircle: document.getElementById('breathing-circle-element'),
      breathingInstruction: document.getElementById('breathing-instruction'),
      btnToggleBreathing: document.getElementById('btn-toggle-breathing'),

      // Soundscape Mixer
      soundSliders: document.querySelectorAll('[data-sound-slider]'),
      soundToggleBtns: document.querySelectorAll('[data-sound-toggle]'),

      // Settings Modal
      settingsModal: document.getElementById('settings-modal'),
      btnCloseModal: document.getElementById('btn-close-modal'),
      btnCancelSettings: document.getElementById('btn-cancel-settings'),
      settingsForm: document.getElementById('settings-form'),
      inputWorkDur: document.getElementById('input-work-dur'),
      inputShortDur: document.getElementById('input-short-dur'),
      inputLongDur: document.getElementById('input-long-dur'),
      themeOptBtns: document.querySelectorAll('.theme-opt-btn'),
      selectChimeSound: document.getElementById('select-chime-sound'),

      // Zen Overlay
      zenOverlay: document.getElementById('zen-overlay'),
      zenTimerText: document.getElementById('zen-timer-text'),
      zenActiveTaskTitle: document.getElementById('zen-active-task-title'),
      btnZenTimerToggle: document.getElementById('btn-zen-timer-toggle'),
      zenStartBtnLabel: document.getElementById('zen-start-btn-label'),
      btnExitZen: document.getElementById('btn-exit-zen')
    };
  }

  init() {
    this.applyTheme(this.settings.theme);
    this.bindEvents();
    this.updateTimerDisplay();
    this.renderActiveTaskBanner();
    this.renderTasks();
    this.updateAnalyticsUI();
    this.initNotesUI();
    this.populateSettingsForm();

    if ('Notification' in window && Notification.permission !== 'granted') {
      Notification.requestPermission();
    }
  }

  // --- Theme Management ---
  applyTheme(themeName) {
    document.documentElement.setAttribute('data-theme', themeName);
    this.settings.theme = themeName;
    this.storage.saveSettings(this.settings);

    // Update settings modal buttons active state
    this.elements.themeOptBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.themeVal === themeName);
    });
  }

  // --- Event Bindings ---
  bindEvents() {
    // Navigation Tabs
    this.elements.tabBtns.forEach(btn => {
      btn.addEventListener('click', () => this.switchTab(btn.dataset.tab));
    });

    // Timer Mode Selector
    this.elements.modeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        if (this.timerState === 'running') {
          if (!confirm('Hay un temporizador en curso. ¿Deseas cambiar de modo y reiniciarlo?')) {
            return;
          }
        }
        this.setMode(btn.dataset.mode);
      });
    });

    // Timer Controls
    this.elements.btnTimerStart.addEventListener('click', () => this.toggleTimer());
    this.elements.btnTimerReset.addEventListener('click', () => this.resetTimer());
    this.elements.btnTimeMinus5.addEventListener('click', () => this.adjustTime(-300));
    this.elements.btnTimePlus5.addEventListener('click', () => this.adjustTime(300));

    // Active Task Select Button
    this.elements.btnChangeActiveTask.addEventListener('click', () => {
      this.switchTab('tasks');
    });

    // Sidebar Quick Ambient Toggles
    this.elements.quickSoundCards.forEach(card => {
      card.addEventListener('click', () => {
        const sound = card.dataset.sound;
        const isActive = card.classList.contains('active');
        card.classList.toggle('active', !isActive);
        this.audio.toggleAmbientSound(sound, !isActive);

        // Sync soundscape tab toggles
        const mixerBtn = document.querySelector(`[data-sound-toggle="${sound}"]`);
        if (mixerBtn) mixerBtn.classList.toggle('active', !isActive);
      });
    });

    // Task Manager Form
    this.elements.addTaskForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = this.elements.taskTitleInput.value.trim();
      const pomoCount = parseInt(this.elements.taskPomoInput.value, 10) || 1;
      if (title) {
        this.addTask(title, pomoCount);
        this.elements.taskTitleInput.value = '';
      }
    });

    // Notes Auto-Save Listener
    let notesTimeout = null;
    this.elements.notesTextarea.addEventListener('input', () => {
      clearTimeout(notesTimeout);
      notesTimeout = setTimeout(() => {
        this.storage.saveNotes(this.elements.notesTextarea.value);
        this.updateNotesWordCount();
      }, 500);
    });

    // Breathing Guide Button
    this.elements.btnToggleBreathing.addEventListener('click', () => this.toggleBreathing());

    // Soundscape Sliders & Toggles
    this.elements.soundSliders.forEach(slider => {
      slider.addEventListener('input', (e) => {
        const sound = slider.dataset.soundSlider;
        const vol = parseFloat(e.target.value);
        this.audio.toggleAmbientSound(sound, true, vol);
      });
    });

    this.elements.soundToggleBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const sound = btn.dataset.soundToggle;
        const quickCard = document.querySelector(`.sound-toggle-card[data-sound="${sound}"]`);
        const isActive = quickCard ? quickCard.classList.contains('active') : false;
        
        if (quickCard) quickCard.classList.toggle('active', !isActive);
        this.audio.toggleAmbientSound(sound, !isActive);
      });
    });

    // Settings Modal
    this.elements.btnSettings.addEventListener('click', () => {
      this.populateSettingsForm();
      this.elements.settingsModal.classList.add('active');
    });

    this.elements.btnCloseModal.addEventListener('click', () => {
      this.elements.settingsModal.classList.remove('active');
    });

    this.elements.btnCancelSettings.addEventListener('click', () => {
      this.elements.settingsModal.classList.remove('active');
    });

    this.elements.themeOptBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        this.applyTheme(btn.dataset.themeVal);
      });
    });

    this.elements.settingsForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveSettingsFromForm();
    });

    // Zen Mode Controls
    this.elements.btnZen.addEventListener('click', () => {
      this.elements.zenOverlay.classList.add('active');
      this.updateZenDisplay();
    });

    this.elements.btnExitZen.addEventListener('click', () => {
      this.elements.zenOverlay.classList.remove('active');
    });

    this.elements.btnZenTimerToggle.addEventListener('click', () => {
      this.toggleTimer();
      this.updateZenDisplay();
    });
  }

  // --- Tab Navigation ---
  switchTab(tabName) {
    this.elements.tabBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });

    this.elements.tabPanels.forEach(panel => {
      panel.classList.toggle('active', panel.id === `panel-${tabName}`);
    });

    if (tabName === 'analytics') {
      this.updateAnalyticsUI();
    }
  }

  // --- Timer Operations ---
  setMode(mode) {
    this.currentMode = mode;
    this.elements.modeBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });

    let durationMins = this.settings.workDuration;
    let labelText = 'Enfoque Profundo';

    if (mode === 'shortBreak') {
      durationMins = this.settings.shortBreakDuration;
      labelText = 'Descanso Corto';
    } else if (mode === 'longBreak') {
      durationMins = this.settings.longBreakDuration;
      labelText = 'Descanso Largo';
    }

    this.totalDuration = durationMins * 60;
    this.timeLeft = this.totalDuration;
    this.elements.timerSessionLabel.textContent = labelText;

    this.stopTimerInterval();
    this.timerState = 'stopped';
    this.updateTimerDisplay();
    this.updateStartButtonLabel('Iniciar');
  }

  toggleTimer() {
    this.audio.ensureContext();
    if (this.timerState === 'running') {
      this.pauseTimer();
    } else {
      this.startTimer();
    }
  }

  startTimer() {
    this.timerState = 'running';
    this.updateStartButtonLabel('Pausar');

    this.intervalId = setInterval(() => {
      this.tick();
    }, 1000);
  }

  pauseTimer() {
    this.stopTimerInterval();
    this.timerState = 'paused';
    this.updateStartButtonLabel('Reanudar');
  }

  resetTimer() {
    this.stopTimerInterval();
    this.timerState = 'stopped';
    this.timeLeft = this.totalDuration;
    this.updateTimerDisplay();
    this.updateStartButtonLabel('Iniciar');
  }

  adjustTime(secondsDelta) {
    this.timeLeft = Math.max(10, this.timeLeft + secondsDelta);
    this.totalDuration = Math.max(this.timeLeft, this.totalDuration);
    this.updateTimerDisplay();
  }

  stopTimerInterval() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  tick() {
    if (this.timeLeft > 0) {
      this.timeLeft--;
      this.updateTimerDisplay();
    } else {
      this.onTimerComplete();
    }
  }

  onTimerComplete() {
    this.stopTimerInterval();
    this.timerState = 'stopped';

    // Play Completion Chime
    this.audio.playCompletionChime(this.settings.chimeSound);

    // Desktop Notification if permitted
    if ('Notification' in window && Notification.permission === 'granted') {
      const modeLabel = this.currentMode === 'work' ? '¡Sesión de Trabajo Completada!' : '¡Descanso Finalizado!';
      new Notification('AuraFocus', {
        body: modeLabel,
        icon: 'favicon.ico'
      });
    }

    // Save session in localStorage if work mode
    if (this.currentMode === 'work') {
      const completedSessionMins = Math.round(this.totalDuration / 60);
      this.storage.addSession({
        type: 'work',
        durationMinutes: completedSessionMins,
        taskId: this.activeTaskId
      });

      // Update active task pomo count
      if (this.activeTaskId) {
        const task = this.tasks.find(t => t.id === this.activeTaskId);
        if (task) {
          task.completedPomos = (task.completedPomos || 0) + 1;
          this.storage.saveTasks(this.tasks);
          this.renderTasks();
        }
      }

      this.completedWorkCycleCount++;
    }

    // Determine next mode in cycle
    let nextMode = 'work';
    if (this.currentMode === 'work') {
      if (this.completedWorkCycleCount % this.settings.longBreakInterval === 0) {
        nextMode = 'longBreak';
      } else {
        nextMode = 'shortBreak';
      }
    } else {
      nextMode = 'work';
    }

    this.setMode(nextMode);
    this.updateAnalyticsUI();

    // Auto-start next session if enabled in settings
    if (nextMode !== 'work' && this.settings.autoStartBreaks) {
      this.startTimer();
    } else if (nextMode === 'work' && this.settings.autoStartPomodoros) {
      this.startTimer();
    }
  }

  updateTimerDisplay() {
    const mins = Math.floor(this.timeLeft / 60);
    const secs = this.timeLeft % 60;
    const formattedTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    this.elements.timerDisplayText.textContent = formattedTime;
    document.title = `${formattedTime} — AuraFocus`;

    // Update SVG Circular Ring stroke-dashoffset
    const progress = this.totalDuration > 0 ? (1 - (this.timeLeft / this.totalDuration)) : 0;
    const offset = this.CIRCUMFERENCE * (1 - progress);
    this.elements.progressRing.style.strokeDashoffset = offset;

    // Sync Zen Mode display
    if (this.elements.zenOverlay.classList.contains('active')) {
      this.updateZenDisplay();
    }
  }

  updateStartButtonLabel(label) {
    this.elements.startBtnLabel.textContent = label;
    this.elements.zenStartBtnLabel.textContent = label;
  }

  updateZenDisplay() {
    const mins = Math.floor(this.timeLeft / 60);
    const secs = this.timeLeft % 60;
    this.elements.zenTimerText.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    const activeTask = this.tasks.find(t => t.id === this.activeTaskId);
    this.elements.zenActiveTaskTitle.textContent = activeTask ? activeTask.title : 'Enfoque Profundo';
  }

  // --- Task Manager ---
  addTask(title, estimatedPomos) {
    const newTask = {
      id: 'task_' + Date.now(),
      title,
      estimatedPomos: estimatedPomos || 1,
      completedPomos: 0,
      completed: false,
      createdAt: Date.now()
    };

    this.tasks.unshift(newTask);
    this.storage.saveTasks(this.tasks);

    if (!this.activeTaskId) {
      this.setActiveTask(newTask.id);
    }

    this.renderTasks();
  }

  toggleTaskComplete(id) {
    const task = this.tasks.find(t => t.id === id);
    if (task) {
      task.completed = !task.completed;
      this.storage.saveTasks(this.tasks);
      this.renderTasks();
    }
  }

  setActiveTask(id) {
    this.activeTaskId = id;
    this.storage.setActiveTaskId(id);
    this.renderActiveTaskBanner();
    this.renderTasks();
  }

  deleteTask(id) {
    this.tasks = this.tasks.filter(t => t.id !== id);
    if (this.activeTaskId === id) {
      this.activeTaskId = this.tasks.length > 0 ? this.tasks[0].id : null;
      this.storage.setActiveTaskId(this.activeTaskId);
      this.renderActiveTaskBanner();
    }
    this.storage.saveTasks(this.tasks);
    this.renderTasks();
  }

  renderActiveTaskBanner() {
    const activeTask = this.tasks.find(t => t.id === this.activeTaskId);
    if (activeTask) {
      this.elements.activeTaskName.textContent = activeTask.title;
    } else {
      this.elements.activeTaskName.textContent = 'Sin tarea seleccionada';
    }
  }

  renderTasks() {
    this.elements.taskListContainer.innerHTML = '';

    if (this.tasks.length === 0) {
      this.elements.taskListContainer.innerHTML = `
        <div style="text-align: center; color: var(--text-muted); padding: 3rem 1rem;">
          <p>No tienes tareas pendientes. ¡Añade una para empezar!</p>
        </div>
      `;
      return;
    }

    this.tasks.forEach(task => {
      const isFocused = task.id === this.activeTaskId;
      const itemEl = document.createElement('div');
      itemEl.className = `task-item ${task.completed ? 'completed' : ''} ${isFocused ? 'active-focus' : ''}`;

      itemEl.innerHTML = `
        <div class="task-left">
          <div class="custom-checkbox" data-action="toggle-check">
            ${task.completed ? '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#030712" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>' : ''}
          </div>
          <span class="task-title-text">${this.escapeHTML(task.title)}</span>
        </div>

        <div class="task-right">
          <span class="pomo-badge">🍅 ${task.completedPomos || 0}/${task.estimatedPomos}</span>
          ${!isFocused ? `<button class="btn-link-focus" data-action="set-focus">Enfocar</button>` : `<span class="task-tag-badge">Activa</span>`}
          <button class="btn-delete-task" data-action="delete" title="Eliminar tarea">✕</button>
        </div>
      `;

      itemEl.querySelector('[data-action="toggle-check"]').addEventListener('click', () => this.toggleTaskComplete(task.id));
      if (!isFocused) {
        itemEl.querySelector('[data-action="set-focus"]').addEventListener('click', () => this.setActiveTask(task.id));
      }
      itemEl.querySelector('[data-action="delete"]').addEventListener('click', () => this.deleteTask(task.id));

      this.elements.taskListContainer.appendChild(itemEl);
    });
  }

  // --- Analytics UI ---
  updateAnalyticsUI() {
    const stats = this.storage.getStats();

    // Mini sidebar stats
    this.elements.miniTodayMins.textContent = `${stats.todayMinutes} min`;
    this.elements.miniTodayCount.textContent = `${stats.todayCount}`;
    this.elements.miniStreakCount.textContent = `${stats.streak} días`;

    // Dashboard stats
    this.elements.statTotalMins.textContent = `${stats.totalMinutes} min`;
    this.elements.statTotalSessions.textContent = `${stats.totalCount}`;
    this.elements.statCurrentStreak.textContent = `${stats.streak} días`;

    // Render Weekly Bar Chart
    this.elements.weeklyChartContainer.innerHTML = '';
    const maxMins = Math.max(...stats.last7Days.map(d => d.minutes), 60);

    stats.last7Days.forEach(day => {
      const heightPercent = Math.min(100, Math.max(4, (day.minutes / maxMins) * 100));
      const col = document.createElement('div');
      col.className = 'chart-bar-col';
      col.innerHTML = `
        <span style="font-size: 0.75rem; color: var(--text-muted);">${day.minutes}m</span>
        <div class="bar-fill" style="height: ${heightPercent}%;"></div>
        <span class="bar-label">${day.dayLabel}</span>
      `;
      this.elements.weeklyChartContainer.appendChild(col);
    });
  }

  // --- Notes UI ---
  initNotesUI() {
    this.elements.notesTextarea.value = this.notes;
    this.updateNotesWordCount();
  }

  updateNotesWordCount() {
    const text = this.elements.notesTextarea.value.trim();
    const words = text ? text.split(/\s+/).length : 0;
    this.elements.notesWordCount.textContent = `${words} palabras | ${text.length} caracteres`;
  }

  // --- Breathing Guide ---
  toggleBreathing() {
    if (this.isBreathingRunning) {
      this.stopBreathing();
    } else {
      this.startBreathing();
    }
  }

  startBreathing() {
    this.isBreathingRunning = true;
    this.elements.btnToggleBreathing.textContent = 'Detener Ejercicio';
    this.runBreathingCycle();
  }

  stopBreathing() {
    this.isBreathingRunning = false;
    clearTimeout(this.breathingTimeout);
    this.elements.btnToggleBreathing.textContent = 'Iniciar Ejercicio';
    this.elements.breathingCircle.className = 'breathing-circle';
    this.elements.breathingInstruction.textContent = 'Inhala';
  }

  runBreathingCycle() {
    if (!this.isBreathingRunning) return;

    this.elements.breathingCircle.className = 'breathing-circle inhale';
    this.elements.breathingInstruction.textContent = 'Inhala (4s)';

    this.breathingTimeout = setTimeout(() => {
      if (!this.isBreathingRunning) return;

      this.elements.breathingCircle.className = 'breathing-circle hold';
      this.elements.breathingInstruction.textContent = 'Mantén (7s)';

      this.breathingTimeout = setTimeout(() => {
        if (!this.isBreathingRunning) return;

        this.elements.breathingCircle.className = 'breathing-circle exhale';
        this.elements.breathingInstruction.textContent = 'Exhala (8s)';

        this.breathingTimeout = setTimeout(() => {
          if (!this.isBreathingRunning) return;
          this.runBreathingCycle();
        }, 8000);

      }, 7000);

    }, 4000);
  }

  // --- Settings Form ---
  populateSettingsForm() {
    this.elements.inputWorkDur.value = this.settings.workDuration;
    this.elements.inputShortDur.value = this.settings.shortBreakDuration;
    this.elements.inputLongDur.value = this.settings.longBreakDuration;
    this.elements.selectChimeSound.value = this.settings.chimeSound || 'zen_bowl';
  }

  saveSettingsFromForm() {
    this.settings.workDuration = parseInt(this.elements.inputWorkDur.value, 10) || 25;
    this.settings.shortBreakDuration = parseInt(this.elements.inputShortDur.value, 10) || 5;
    this.settings.longBreakDuration = parseInt(this.elements.inputLongDur.value, 10) || 15;
    this.settings.chimeSound = this.elements.selectChimeSound.value;

    this.storage.saveSettings(this.settings);
    this.setMode(this.currentMode);
    this.elements.settingsModal.classList.remove('active');
  }

  // Helper
  escapeHTML(str) {
    return str.replace(/[&<>'"]/g, 
      tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
    );
  }
}

// Initialize on DOM ready
document.addEventListener('DOMContentLoaded', () => {
  window.auraApp = new AuraFocusApp();
});
