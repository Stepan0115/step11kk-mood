// Генерация XML-раскладок Android-виджета (5 адаптивных вариантов).
// Запуск: node scripts/generate-widget-layouts.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'android', 'app', 'src', 'main', 'res', 'layout');
await mkdir(outDir, { recursive: true });

const HEADER = `<?xml version="1.0" encoding="utf-8"?>\n`;

function strip(marginTop) {
  const cols = [];
  for (let i = 0; i < 7; i += 1) {
    cols.push(`            <LinearLayout
                android:id="@+id/widget_day_col_${i}"
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_weight="1"
                android:gravity="center_horizontal"
                android:orientation="vertical"
                android:paddingTop="2dp"
                android:paddingBottom="2dp">

                <TextView
                    android:id="@+id/widget_day_emoji_${i}"
                    android:layout_width="wrap_content"
                    android:layout_height="18dp"
                    android:gravity="center"
                    android:includeFontPadding="false"
                    android:maxLines="1"
                    android:text="·"
                    android:textColor="@color/widget_muted"
                    android:textSize="14sp" />

                <TextView
                    android:id="@+id/widget_day_label_${i}"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:fontFamily="sans-serif-medium"
                    android:includeFontPadding="false"
                    android:maxLines="1"
                    android:textColor="@color/widget_muted"
                    android:textSize="9sp" />
            </LinearLayout>`);
  }
  return `        <LinearLayout
            android:id="@+id/widget_strip"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="${marginTop}dp"
            android:orientation="horizontal"
            android:weightSum="7">

${cols.join('\n\n')}
        </LinearLayout>`;
}

function headerRow(marginBottom) {
  return `        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginBottom="${marginBottom}dp"
            android:gravity="center_vertical"
            android:orientation="horizontal">

            <TextView
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_weight="1"
                android:ellipsize="end"
                android:fontFamily="sans-serif"
                android:includeFontPadding="false"
                android:maxLines="1"
                android:text="@string/widget_title"
                android:textColor="@color/widget_muted"
                android:textSize="10sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/widget_avg"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:layout_marginStart="6dp"
                android:background="@drawable/widget_pill"
                android:fontFamily="sans-serif-medium"
                android:includeFontPadding="false"
                android:maxLines="1"
                android:paddingStart="8dp"
                android:paddingTop="3dp"
                android:paddingEnd="8dp"
                android:paddingBottom="3dp"
                android:text="Среднее: —"
                android:textColor="@color/widget_text"
                android:textSize="10sp" />
        </LinearLayout>`;
}

function emojiScoreRow({ emojiSize, scoreSize, statusSize, marginTop, paddingHorizontal = 0 }) {
  return `        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="${marginTop}dp"
            android:gravity="center_vertical"
            android:orientation="horizontal"
            android:paddingStart="${paddingHorizontal}dp"
            android:paddingEnd="${paddingHorizontal}dp">

            <TextView
                android:id="@+id/widget_emoji"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:includeFontPadding="false"
                android:maxLines="1"
                android:text="📝"
                android:textSize="${emojiSize}sp" />

            <LinearLayout
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_marginStart="8dp"
                android:layout_weight="1"
                android:orientation="vertical">

                <TextView
                    android:id="@+id/widget_score"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:fontFamily="sans-serif"
                    android:includeFontPadding="false"
                    android:maxLines="1"
                    android:text="?"
                    android:textColor="@color/widget_text"
                    android:textSize="${scoreSize}sp"
                    android:textStyle="bold" />

                <TextView
                    android:id="@+id/widget_status"
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content"
                    android:layout_marginTop="1dp"
                    android:ellipsize="end"
                    android:fontFamily="sans-serif-medium"
                    android:includeFontPadding="false"
                    android:maxLines="1"
                    android:text="Оценить день"
                    android:textColor="@color/widget_muted"
                    android:textSize="${statusSize}sp" />
            </LinearLayout>
        </LinearLayout>`;
}

function frame(padding, inner) {
  return `${HEADER}<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/widget_bg"
    android:padding="${padding}dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:orientation="vertical">

${inner}
    </LinearLayout>
</FrameLayout>
`;
}

// 2×2 — компактный: эмодзи, оценка/вопрос, подпись.
const small = `${HEADER}<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/widget_bg"
    android:padding="12dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:gravity="center_vertical"
        android:orientation="horizontal">

        <TextView
            android:id="@+id/widget_emoji"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:includeFontPadding="false"
            android:maxLines="1"
            android:text="📝"
            android:textSize="32sp" />

        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_marginStart="7dp"
            android:layout_weight="1"
            android:orientation="vertical">

            <TextView
                android:id="@+id/widget_score"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:fontFamily="sans-serif"
                android:includeFontPadding="false"
                android:maxLines="1"
                android:text="?"
                android:textColor="@color/widget_text"
                android:textSize="24sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/widget_status"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:layout_marginTop="2dp"
                android:ellipsize="end"
                android:fontFamily="sans-serif-medium"
                android:includeFontPadding="false"
                android:maxLines="2"
                android:text="Оценить день"
                android:textColor="@color/widget_muted"
                android:textSize="11sp" />
        </LinearLayout>
    </LinearLayout>
</FrameLayout>
`;

// 3×2 (базовая) — верхняя строка с эмодзи и оценкой + полоса 7 дней.
const medium = frame(
  12,
  `${emojiScoreRow({ emojiSize: 34, scoreSize: 20, statusSize: 11, marginTop: 0 })}
${strip(5)}`,
);

// 4×2 — шапка с названием и средним, строка оценки, полоса 7 дней.
const wideShort = frame(
  10,
  `${headerRow(3)}
${emojiScoreRow({ emojiSize: 28, scoreSize: 18, statusSize: 10, marginTop: 0 })}
${strip(3)}`,
);

// 3×3 — шапка, крупный эмодзи по центру, оценка, полоса 7 дней.
const tall = frame(
  12,
  `${headerRow(4)}
        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="0dp"
            android:layout_weight="1"
            android:gravity="center"
            android:orientation="vertical">

            <TextView
                android:id="@+id/widget_emoji"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:includeFontPadding="false"
                android:maxLines="1"
                android:text="📝"
                android:textSize="36sp" />

            <TextView
                android:id="@+id/widget_score"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:layout_marginTop="2dp"
                android:fontFamily="sans-serif"
                android:includeFontPadding="false"
                android:maxLines="1"
                android:text="?"
                android:textColor="@color/widget_text"
                android:textSize="22sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/widget_status"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="1dp"
                android:ellipsize="end"
                android:fontFamily="sans-serif-medium"
                android:gravity="center_horizontal"
                android:includeFontPadding="false"
                android:maxLines="1"
                android:text="Оценить день"
                android:textColor="@color/widget_muted"
                android:textSize="12sp" />
        </LinearLayout>
${strip(4)}`,
);

// 4×3 и больше — шапка, крупный блок оценки с подсказкой, полоса 7 дней.
const wide = frame(
  14,
  `${headerRow(6)}
        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="0dp"
            android:layout_weight="1"
            android:gravity="center_vertical"
            android:orientation="horizontal">

            <TextView
                android:id="@+id/widget_emoji"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:includeFontPadding="false"
                android:maxLines="1"
                android:text="📝"
                android:textSize="46sp" />

            <LinearLayout
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_marginStart="12dp"
                android:layout_weight="1"
                android:orientation="vertical">

                <TextView
                    android:id="@+id/widget_score"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:fontFamily="sans-serif"
                    android:includeFontPadding="false"
                    android:maxLines="1"
                    android:text="?"
                    android:textColor="@color/widget_text"
                    android:textSize="26sp"
                    android:textStyle="bold" />

                <TextView
                    android:id="@+id/widget_status"
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content"
                    android:layout_marginTop="2dp"
                    android:ellipsize="end"
                    android:fontFamily="sans-serif-medium"
                    android:includeFontPadding="false"
                    android:maxLines="1"
                    android:text="Оценить день"
                    android:textColor="@color/widget_text"
                    android:textSize="13sp" />

                <TextView
                    android:id="@+id/widget_hint"
                    android:layout_width="match_parent"
                    android:layout_height="wrap_content"
                    android:layout_marginTop="2dp"
                    android:ellipsize="end"
                    android:includeFontPadding="false"
                    android:maxLines="1"
                    android:text="Нажмите, чтобы оценить"
                    android:textColor="@color/widget_muted"
                    android:textSize="10sp" />
            </LinearLayout>
        </LinearLayout>
${strip(6)}`,
);

const files = {
  'widget_small.xml': small,
  'widget_medium.xml': medium,
  'widget_wide_short.xml': wideShort,
  'widget_tall.xml': tall,
  'widget_wide.xml': wide,
};

for (const [name, content] of Object.entries(files)) {
  await writeFile(resolve(outDir, name), content, 'utf8');
}
console.log(`Раскладки виджета записаны: ${Object.keys(files).join(', ')}`);
