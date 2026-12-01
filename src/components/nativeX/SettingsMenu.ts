import { Component } from "./Component";
import { Button } from "./Button";
import { EventEmitter } from "../../native/EventEmitter";
import { GAME_TITLE } from "../../lib/gameBranding";

export const SettingsMenuEvents = {
  PASSWORD_CHANGE: "password_change",
  PASSWORD_SUCCESS: "password_success",
  PASSWORD_ERROR: "password_error",
  EXIT_GAME: "exit_game",
  EXIT_LOGOUT: "exit_logout",
  CONTINUE: "continue",
} as const;

export type SettingsMenuEvent = keyof typeof SettingsMenuEvents;

export interface SettingsMenuOptions {
  userEmail?: string;
  musicVolume?: number;
  sfxVolume?: number;
  onMusicVolumeChange?: (v: number) => void;
  onSfxVolumeChange?: (v: number) => void;
  onClose?: () => void;
  onContinue?: () => void;
  onExitGame?: () => void;
  onExitAndLogout?: () => void;
  exitCountdown?: number | null;
}

export class SettingsMenu extends Component {
  private options: SettingsMenuOptions;
  private emitter: EventEmitter;
  private passwordFormOpen = false;
  private errorElement: HTMLElement | null = null;
  private successElement: HTMLElement | null = null;
  private musicSlider: HTMLInputElement | null = null;
  private sfxSlider: HTMLInputElement | null = null;
  private continueButton: Button | null = null;
  private exitGameButton: Button | null = null;
  private exitLogoutButton: Button | null = null;

  constructor(parent: HTMLElement | null, options: SettingsMenuOptions = {}) {
    super(parent);
    this.options = {
      userEmail: "",
      musicVolume: 0.5,
      sfxVolume: 0.5,
      onMusicVolumeChange: () => {},
      onSfxVolumeChange: () => {},
      onClose: () => {},
      onContinue: () => {},
      onExitGame: () => {},
      onExitAndLogout: () => {},
      exitCountdown: null,
      ...options,
    };
    this.emitter = new EventEmitter();
    this.init();
  }

  protected createRootElement(): HTMLElement {
    const wrapper = document.createElement("div");
    wrapper.className = "native-menu-overlay";
    wrapper.setAttribute("role", "presentation");
    wrapper.addEventListener("click", () => this.handleOverlayClick());

    const card = document.createElement("div");
    card.className = "native-menu-card";
    card.addEventListener("click", (e) => e.stopPropagation());

    const header = document.createElement("div");
    header.className = "native-menu-header";

    const titleBlock = document.createElement("div");
    titleBlock.className = "native-menu-title-block";

    const gameTitle = document.createElement("p");
    gameTitle.className = "native-menu-game-title";
    gameTitle.textContent = GAME_TITLE;
    titleBlock.appendChild(gameTitle);

    const title = document.createElement("h2");
    title.className = "native-menu-title";
    title.textContent = "Настройки";
    titleBlock.appendChild(title);

    const meta = document.createElement("p");
    meta.className = "native-menu-meta";
    meta.textContent = this.options.userEmail || "";
    titleBlock.appendChild(meta);

    const closeBtn = document.createElement("button");
    closeBtn.className = "native-menu-close";
    closeBtn.setAttribute("aria-label", "Закрыть");
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", () => this.handleClose());

    header.appendChild(titleBlock);
    header.appendChild(closeBtn);
    card.appendChild(header);

    const body = document.createElement("div");
    body.className = "native-menu-body";
    body.appendChild(
      this.createVolumeRow(
        "Музыка",
        "musicSlider",
        this.options.musicVolume || 0.5,
        (v) => this.handleMusicVolumeChange(v)
      )
    );
    body.appendChild(
      this.createVolumeRow(
        "Звук",
        "sfxSlider",
        this.options.sfxVolume || 0.5,
        (v) => this.handleSfxVolumeChange(v)
      )
    );

    const passwordRow = document.createElement("div");
    passwordRow.className = "native-menu-row";
    const changePasswordBtn = new Button(null, {
      text: "Сменить пароль",
      className: "native-secondary-button",
      onClick: () => this.togglePasswordForm(),
    });
    passwordRow.appendChild(changePasswordBtn.getElement());
    body.appendChild(passwordRow);

    this.errorElement = document.createElement("div");
    this.errorElement.className = "native-password-error";
    this.errorElement.style.display = "none";
    body.appendChild(this.errorElement);

    this.successElement = document.createElement("div");
    this.successElement.className = "native-password-success";
    this.successElement.style.display = "none";
    body.appendChild(this.successElement);

    card.appendChild(body);

    const actions = document.createElement("div");
    actions.className = "native-menu-actions";

    this.continueButton = new Button(null, {
      text: "Продолжить",
      className: "native-primary-button",
      onClick: () => this.handleContinue(),
    });
    actions.appendChild(this.continueButton.getElement());

    this.exitGameButton = new Button(null, {
      text: "Выйти из игры",
      className: "native-secondary-button",
      onClick: () => this.handleExitGame(),
      disabled: this.options.exitCountdown !== null,
    });
    actions.appendChild(this.exitGameButton.getElement());

    this.exitLogoutButton = new Button(null, {
      text: "Выйти из аккаунта",
      className: "native-secondary-button",
      onClick: () => this.handleExitLogout(),
      disabled: this.options.exitCountdown !== null,
    });
    actions.appendChild(this.exitLogoutButton.getElement());

    card.appendChild(actions);
    wrapper.appendChild(card);
    return wrapper;
  }

  protected render(): void {
    if (this.musicSlider) {
      this.musicSlider.value = String(this.options.musicVolume || 0.5);
    }
    if (this.sfxSlider) {
      this.sfxSlider.value = String(this.options.sfxVolume || 0.5);
    }
    if (this.exitGameButton) {
      this.exitGameButton.setDisabled(this.options.exitCountdown !== null);
    }
    if (this.exitLogoutButton) {
      this.exitLogoutButton.setDisabled(this.options.exitCountdown !== null);
    }
  }

  protected attachEventListeners(): void {}
  protected detachEventListeners(): void {}

  private handleOverlayClick(): void {
    this.handleClose();
  }

  private handleClose(): void {
    this.passwordFormOpen = false;
    this.clearMessages();
    this.options.onClose?.();
    this.emitter.emit(SettingsMenuEvents.CONTINUE);
  }

  private handleContinue(): void {
    this.handleClose();
    this.options.onContinue?.();
  }

  private handleExitGame(): void {
    this.passwordFormOpen = false;
    this.clearMessages();
    this.options.onExitGame?.();
    this.emitter.emit(SettingsMenuEvents.EXIT_GAME);
  }

  private handleExitLogout(): void {
    this.passwordFormOpen = false;
    this.clearMessages();
    this.options.onExitAndLogout?.();
    this.emitter.emit(SettingsMenuEvents.EXIT_LOGOUT);
  }

  private createVolumeRow(
    label: string,
    id: string,
    value: number,
    onChange: (value: number) => void
  ): HTMLElement {
    const row = document.createElement("div");
    row.className = "native-menu-row";

    const labelSpan = document.createElement("span");
    labelSpan.className = "native-menu-label";
    labelSpan.textContent = label;

    const slider = document.createElement("input");
    slider.type = "range";
    slider.className = "native-menu-slider";
    slider.id = id;
    slider.min = "0";
    slider.max = "1";
    slider.step = "0.05";
    slider.value = String(value);

    const valueSpan = document.createElement("span");
    valueSpan.className = "native-menu-value";
    valueSpan.textContent = `${Math.round(value * 100)}%`;

    slider.addEventListener("input", (e) => {
      const target = e.target as HTMLInputElement;
      const next = parseFloat(target.value);
      valueSpan.textContent = `${Math.round(next * 100)}%`;
      onChange(next);
    });

    row.appendChild(labelSpan);
    row.appendChild(slider);
    row.appendChild(valueSpan);

    if (id === "musicSlider") this.musicSlider = slider;
    else if (id === "sfxSlider") this.sfxSlider = slider;

    return row;
  }

  private handleMusicVolumeChange(value: number): void {
    this.options.onMusicVolumeChange?.(value);
  }

  private handleSfxVolumeChange(value: number): void {
    this.options.onSfxVolumeChange?.(value);
  }

  private togglePasswordForm(): void {
    this.passwordFormOpen = !this.passwordFormOpen;
    this.clearMessages();
    this.render();
  }

  public setOptions(patch: Partial<SettingsMenuOptions>): void {
    this.options = { ...this.options, ...patch };
    this.render();
  }

  public on(eventType: string, callback: (event: unknown) => void): () => void {
    return this.emitter.on(eventType, callback);
  }

  public showError(message: string): void {
    if (this.errorElement) {
      this.errorElement.textContent = message;
      this.errorElement.style.display = "";
    }
  }

  public showSuccess(message: string): void {
    if (this.successElement) {
      this.successElement.textContent = message;
      this.successElement.style.display = "";
    }
  }

  public clearMessages(): void {
    if (this.errorElement) this.errorElement.style.display = "none";
    if (this.successElement) this.successElement.style.display = "none";
  }
}
