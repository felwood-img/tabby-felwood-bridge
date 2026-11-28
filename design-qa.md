# Graphite interface checks

[Русский](#русский)

The screenshots in `screenshots/` show the installed Tabby interface with demo data. Visual checks covered the graphite surfaces, separate tab strips, path bars and bottom queue. Secondary columns are subdued, and the current tab and selection remain visible in each pane. The conflict dialog remains readable over dimmed panes with the queue collapsed.

The two-profile SSH scenario covered independent tabs, restoring paths and selections, Ctrl+1/2 through Electron input events, Shift+Tab, dismissing the profile picker, transfers and cancellation, queue state and closing tabs. A long filename was used to check context menu placement near the bottom and right edges. Physical Fn behavior on a Mac keyboard still needs manual verification.

The visual checks passed.

## Русский

Снимки в каталоге screenshots сделаны в окне установленного Tabby. Сверены графитовые поверхности, расположение двух полос вкладок, строк пути и нижней очереди. Служебные колонки приглушены, текущие вкладки и выделения видны на обеих сторонах. При конфликте имён окно выбора читается поверх затемнённых панелей со свёрнутой очередью.

В сценарии с двумя SSH-профилями проверены независимые вкладки, восстановление выделения и пути, переключение Ctrl+1/2 через события ввода Electron, Shift+Tab, отмена выбора профиля, передача и отмена, сохранение состояния очереди, закрытие вкладки. Для длинного имени проверено положение контекстного меню у правой и нижней границ окна. Физическая клавиша Fn на клавиатуре macOS требует ручной проверки.

Итог визуальной проверки: пройдена.
