import { BGN_PER_EUR } from './db.js';

const AUTHORITIES = {
  ial: {
    id: 'ial',
    name: 'Изпълнителна агенция по лекарствата (ИАЛ)',
    email: 'bda@bda.bg',
    address: 'ул. „Дамян Груев“ № 8, 1303 София',
    portal: 'https://www.bda.bg/',
    role: 'Контрол върху недостига, СЕСПА, паралелния износ и преустановени продажби',
  },
  kzp: {
    id: 'kzp',
    name: 'Комисия за защита на потребителите (КЗП) / НСЦРЛП',
    email: 'info@kzp.bg',
    cc: 'office@ncpr.bg',
    address: 'ул. „Врабча“ № 1, 1000 София',
    portal: 'https://kzp.bg/',
    role: 'Контрол върху незаконни надценки над пределната цена по чл. 261а ЗЛПХМ',
  },
  mz: {
    id: 'mz',
    name: 'Министерство на здравеопазването (МЗ)',
    email: 'delovodstvo@mh.government.bg',
    address: 'пл. „Света Неделя“ № 5, 1000 София',
    portal: 'https://www.mh.government.bg/',
    role: 'Заповеди за забрана за износ (чл. 217а ЗЛПХМ) и лекарствена политика',
  },
};

function fmtEurBgn(eur) {
  if (eur == null || Number.isNaN(Number(eur))) return '—';
  const e = Number(eur);
  return `${e.toFixed(2)} € (${(e * BGN_PER_EUR).toFixed(2)} лв.)`;
}

export function generateOfficialComplaint({
  type, // 'overcharge' | 'shortage' | 'delisting'
  drug,
  pharmacyName = '',
  pharmacyCity = 'Бургас',
  paidPriceEur = null,
  withNhif = false,
  incidentDate = new Date().toISOString().slice(0, 10),
  citizenName = '[Трите Ви имена]',
  citizenContact = '[Телефон и/или имейл за обратна връзка]',
  extraDetails = '',
}) {
  const auth = type === 'overcharge' ? AUTHORITIES.kzp : type === 'delisting' ? AUTHORITIES.mz : AUTHORITIES.ial;
  const isOtc = Boolean(drug?.is_otc);
  const useNhifCap = Boolean(withNhif) && !isOtc && drug != null;
  const applicableCap = drug ? (useNhifCap ? Number(drug.patient_copay) : Number(drug.ceiling_price)) : null;

  const overchargeEur =
    type === 'overcharge' && paidPriceEur != null && applicableCap != null
      ? Math.max(0, Number((Number(paidPriceEur) - applicableCap).toFixed(2)))
      : null;

  const drugLabel = drug
    ? isOtc
      ? `${drug.name} (активно вещество: ${drug.inn}, ${drug.strength}, ${drug.form}, опаковка ${drug.pack_text || drug.pack_qty || '—'}, Нац. №: ${drug.national_number || '—'}, без лекарско предписание)`
      : `${drug.name} (активно вещество: ${drug.inn}, ${drug.strength}, ${drug.form}, опаковка ${drug.pack_text || drug.pack_qty || '—'}, НЗОК код: ${drug.nhif_code || '—'}, Нац. №: ${drug.national_number || '—'})`
    : 'Непосочен лекарствен продукт';

  let subject = '';
  let body = '';

  if (type === 'overcharge') {
    subject = `СИГНАЛ за нарушение на максималната продажна цена по чл. 261а ЗЛПХМ — ${drug?.name || 'лекарство'}`;

    const registerIntro = isOtc
      ? 'Регистъра на максималните продажни цени на лекарствените продукти, отпускани без лекарско предписание (НСЦРЛП, актуализация 02.11.2026 г.)'
      : 'Позитивния лекарствен списък (ПЛС / НЗОК, в сила от 16.11.2026 г.)';

    const priceLines = isOtc
      ? `• Максимална продажна цена по регистъра на НСЦРЛП (без рецепта): ${fmtEurBgn(drug?.ceiling_price)}`
      : `• Официална пределна цена на дребно (чл. 261а, ал. 1 ЗЛПХМ): ${fmtEurBgn(drug?.ceiling_price)}
• Заплащане от НЗОК (${drug?.reimb_pct ?? 0}%): ${fmtEurBgn(drug?.nhif_pays)}
• Максимално доплащане от пациент по НЗОК: ${fmtEurBgn(drug?.patient_copay)}${
          useNhifCap ? ' (лекарството е закупено с рецепта по НЗОК)' : ''
        }`;

    const legalBasisLine = isOtc
      ? 'Напомням, че съгласно чл. 261а от Закона за лекарствените продукти в хуманната медицина (ЗЛПХМ) и Наредбата за условията, правилата и реда за регулиране и регистриране на цените на лекарствените продукти, аптеките нямат право да продават лекарствени продукти без лекарско предписание на цена по-висока от регистрираната максимална продажна цена в НСЦРЛП.'
      : 'Напомням, че съгласно чл. 261а, ал. 1 от Закона за лекарствените продукти в хуманната медицина (ЗЛПХМ) и Наредбата за регулиране и регистриране на цените на лекарствените продукти, аптеките нямат право да продават лекарствени продукти по лекарско предписание на цена по-висока от утвърдената пределна цена (или максималното доплащане при отпускане по НЗОК).';

    body = `ДО
${auth.name}
${auth.address}
Копие: Изпълнителна агенция по лекарствата (bda@bda.bg) / НСЦРЛП (office@ncpr.bg)

ОТ: ${citizenName}
Контакт: ${citizenContact}
Дата: ${incidentDate}

ОТНОСНО: Сигнал за продажба на лекарствен продукт на цена над утвърдения законов таван по чл. 261а от ЗЛПХМ

Уважаеми госпожи и господа,

На основание чл. 107 и чл. 119 от Административнопроцесуалния кодекс (АПК) подавам настоящия сигнал за установено нарушение на максималната продажна цена на следния лекарствен продукт от ${registerIntro}:

• Лекарствен продукт: ${drugLabel}
${priceLines}
• Поискана / платена цена в аптеката: ${fmtEurBgn(paidPriceEur)}
• Установено превишение над ${useNhifCap ? 'максималното доплащане по НЗОК' : 'законовия таван'}: ${
      overchargeEur != null && overchargeEur > 0
        ? `+${fmtEurBgn(overchargeEur)}`
        : 'Поискана надценка / несъответствие'
    }
• Аптека и населено място: ${pharmacyName || '[Име и адрес на аптеката]'}, гр. ${pharmacyCity}
• Дата на инцидента: ${incidentDate}
${extraDetails ? `\nДопълнителни обстоятелства:\n${extraDetails}\n` : ''}
${legalBasisLine}

МОЛЯ:
1. Да извършите проверка в посочения обект (вкл. на издадения фискален бон / софтуерен отчет);
2. При установяване на нарушение да наложите предвидената в ЗЛПХМ санкция;
3. Да ме уведомите писмено в законоустановения срок за резултата от проверката.

Прилагам: [Прикачете снимка на касовия бон${!isOtc ? ' / рецептата' : ''}]

С уважение,
${citizenName}`;
  } else if (type === 'delisting') {
    const dec1Summary =
      drug?.dec1_change?.type === 'delisted'
        ? 'ЗАЛИЧЕН от Приложение № 1 на ПЛС-НЗОК'
        : drug?.dec1_change?.type === 'copay_up'
        ? `Повишено доплащане от ${fmtEurBgn(drug.dec1_change.old_copay)} на ${fmtEurBgn(drug.dec1_change.new_copay)}`
        : drug?.dec1_change?.type === 'copay_down'
        ? `Промяна в доплащането от ${fmtEurBgn(drug.dec1_change.old_copay)} на ${fmtEurBgn(drug.dec1_change.new_copay)}`
        : 'Промяна в условията за реимбурсиране / достъп от 01.12.2026 г.';

    subject = `ЗАПИТВАНЕ И СИГНАЛ относно промени в ПЛС–НЗОК от 01.12.2026 г. — ${drug?.name || 'лекарство'}`;
    body = `ДО
${auth.name}
${auth.address}
Копие: Национална здравноосигурителна каса (nhif@nhif.bg)

ОТ: ${citizenName}
Контакт: ${citizenContact}
Дата: ${incidentDate}

ОТНОСНО: Сигнал за затруднен достъп на пациенти след промяна в ПЛС–НЗОК от 01.12.2026 г.

Уважаеми госпожи и господа,

Във връзка с публикуваното изменение на Списъка с лекарствени продукти, заплащани от НЗОК (в сила от 01.12.2026 г.), сигнализирам за влошаване на достъпа до следната терапия:

• Лекарствен продукт: ${drugLabel}
• Настояща пределна цена (16.11.2026 г.): ${fmtEurBgn(drug?.ceiling_price)}${
      !isOtc ? ` (доплащане по НЗОК: ${fmtEurBgn(drug?.patient_copay)})` : ''
    }
• Промяна от 01.12.2026 г.: ${dec1Summary}
${extraDetails ? `\nОбстоятелства:\n${extraDetails}\n` : ''}
Моля да предприемете мерки за гарантиране на непрекъснатост на лечението и да предоставите официална информация за осигурените алтернативни терапии с активно вещество ${drug?.inn || '—'}, покривани от НЗОК.

С уважение,
${citizenName}`;
  } else {
    subject = `СИГНАЛ за липса / недостиг на лекарствен продукт в аптечната мрежа — ${drug?.name || 'лекарство'}`;
    body = `ДО
${auth.name}
${auth.address}
Копие: Министерство на здравеопазването (delovodstvo@mh.government.bg)

ОТ: ${citizenName}
Контакт: ${citizenContact}
Дата: ${incidentDate}

ОТНОСНО: Сигнал за липса в аптечната мрежа и риск от прекъсване на лечението (чл. 217а и чл. 217в ЗЛПХМ / СЕСПА)

Уважаеми госпожи и господа,

Подавам официален сигнал за липса и невъзможност за снабдяване със следния лекарствен продукт:

• Лекарствен продукт: ${drugLabel}
• Населено място и проверени аптеки: гр. ${pharmacyCity}${pharmacyName ? ` — ${pharmacyName}` : ' (множество аптеки от открит тип)'}
• Дата на проверка: ${incidentDate}
${drug?.shortage ? `• Статус по официални данни: ${drug.shortage.status_bg} (${drug.shortage.order_ref})\n` : ''}${extraDetails ? `\nДопълнителни обстоятелства (напр. отказ от склад на търговец на едро):\n${extraDetails}\n` : ''}
МОЛЯ:
1. Да извършите незабавна проверка чрез системата СЕСПА за наличните количества при търговците на едро и притежателя на разрешението за употреба (${drug?.mah || '—'});
2. Да проверите наличие на неправомерни откази за доставка към аптеки или паралелен износ в нарушение на чл. 217а / чл. 217в от ЗЛПХМ;
3. Да ме уведомите в законовия срок къде пациентите в област ${pharmacyCity} могат да се снабдят с продукта или с негов терапевтичен еквивалент.

С уважение,
${citizenName}`;
  }

  const mailtoUrl = `mailto:${encodeURIComponent(auth.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  return {
    authority: auth,
    subject,
    body,
    mailtoUrl,
    legalTip: 'ВАЖНО ПО ЗАКОН (АПК): Анонимните сигнали не се разглеждат от държавните органи. Преди изпращане попълнете трите си имена и контакт, или изпратете директно през ССЕВ (edelivery.egov.bg) за автоматичен входящ номер.',
  };
}
