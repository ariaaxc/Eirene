import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Button, ReceiptUpload, ReceiptVerification, type ReceiptItem } from '../components';
import { clearFridge, deleteFridgeProduct, getFridge, type FridgeData, type FridgeProduct } from '../fridge/fridgeApi';
import { getFreshness } from '../fridge/freshness';
import { AddFridgeProduct } from './AddFridgeProduct';
import { confirmReceipt, scanReceipt, syncReceiptToFridge } from '../api/receipt';
import type { ReceiptDraftItem } from '../components/ReceiptVerification';
import './fridge.css';

const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
function validNumber(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value) && value >= 0; }

function CapacityCard({ data }: { data: FridgeData }) {
  const valid = validNumber(data.total_weight) && validNumber(data.fill_percentage) && data.fill_percentage <= 100;
  const used = valid ? data.total_weight! : 0;
  const percent = valid ? data.fill_percentage! : 0;
  return <section className="fridge-capacity" aria-labelledby="capacity-heading">
    <div className="fridge-capacity__head"><div><p className="fridge-kicker">ВАШ ХОЛОДИЛЬНИК</p><h2 id="capacity-heading">Заполненность</h2></div><span className="fridge-capacity__icon" aria-hidden="true">▥</span></div>
    {valid ? <>
      <div className="fridge-capacity__numbers"><strong>{number.format(percent)}%</strong><span>{number.format(used)} г продуктов</span></div>
      <div className="fridge-progress" role="progressbar" aria-label="Заполненность холодильника по весу" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`${number.format(percent)}%, ${number.format(used)} г продуктов`}><span style={{ width: `${percent}%` }} /></div>
      <div className="fridge-capacity__foot"><span>Оценка сервера по весу продуктов</span></div>
    </> : <p className="fridge-capacity__empty">Данных о заполненности пока нет</p>}
  </section>;
}

function ProductCard({ product, disabled, onDelete }: { product: FridgeProduct; disabled: boolean; onDelete: (id: number) => void }) {
  const freshness = getFreshness(product.expires_at);
  const details = [validNumber(product.quantity) ? `${number.format(product.quantity)} ${product.unit}` : null].filter(Boolean);
  return <article className={`fridge-product fridge-product--${freshness.kind}`}>
    <div className="fridge-product__top"><div className="fridge-product__name"><span className="fridge-dot" aria-hidden="true" /><h3>{product.name}</h3></div><span className={`fridge-badge fridge-badge--${freshness.kind}`}>{freshness.label}</span></div>
    <div className="fridge-product__details"><span>{details.length ? details.join(' · ') : 'Количество не указано'}</span><span>{freshness.dateLabel ? `Годен до ${freshness.dateLabel}` : 'Дата не указана'}</span></div>
    <div className="fridge-product__actions"><Button type="button" variant="danger" size="sm" disabled={disabled} aria-label={`Удалить ${product.name}`} onClick={() => onDelete(product.id)}>Удалить</Button></div>
  </article>;
}

export function FridgePage() {
  const [data, setData] = useState<FridgeData | null>(null);
  const [state, setState] = useState<'loading' | 'error' | 'ready'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const deletePending = useRef(false);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptVersion, setReceiptVersion] = useState(0);
  const [receiptStatus, setReceiptStatus] = useState<'idle' | 'submitting' | 'confirmed'>('idle');
  const [receiptError, setReceiptError] = useState('');
  const [scanStatus, setScanStatus] = useState<'idle' | 'scanning' | 'done' | 'error'>('idle');
  const [scanError, setScanError] = useState('');
  const [scannedItems, setScannedItems] = useState<ReceiptDraftItem[]>([]);
  const [receiptId, setReceiptId] = useState<number | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'sending' | 'sent' | 'unknown'>('idle');
  const receiptPending = useRef(false);
  const scanPending = useRef(false);
  const syncPending = useRef(false);
  const handleDelete = async (id?: number) => {
    if (deletePending.current) return;
    setConfirmClear(false);
    deletePending.current = true; setDeleting(true); setDeleteError('');
    try {
      if (id === undefined) await clearFridge();
      else await deleteFridgeProduct(id);
    } catch {
      setDeleteError('Не удалось удалить продукты. Проверьте соединение и попробуйте снова.');
      deletePending.current = false; setDeleting(false); return;
    }
    try {
      const result = await getFridge();
      setData(result);
    } catch {
      setState('error');
    } finally { deletePending.current = false; setDeleting(false); }
  };
  const handleScan = async () => {
    if (!receiptFile || scanPending.current) return;
    if (receiptFile.type !== 'image/jpeg') { setScanError('Для распознавания выберите фото в формате JPG. Другие файлы можно заполнить вручную.'); return; }
    scanPending.current = true; setScanStatus('scanning'); setScanError('');
    try {
      const parsed = await scanReceipt(receiptFile);
      setScannedItems(parsed.map(item => ({ name: item.matched_name || item.name || item.clean_name || item.raw_name, raw_name: item.raw_name, product_id: item.product_id, price: item.price, quantity: item.quantity })));
      setReceiptVersion(value => value + 1); setScanStatus('done');
    } catch { setScanStatus('error'); setScanError('Не удалось распознать чек. Попробуйте ещё раз или заполните список вручную.'); }
    finally { scanPending.current = false; }
  };
  const handleConfirm = async (storeName: string, items: ReceiptItem[]) => {
    if (receiptPending.current || receiptStatus === 'confirmed') return;
    receiptPending.current = true;
    setReceiptStatus('submitting');
    setReceiptError('');
    try {
      const id = await confirmReceipt(storeName, items);
      setReceiptId(id);
      setReceiptStatus('confirmed');
    } catch (error) {
      const detail: unknown = axios.isAxiosError(error) ? error.response?.data?.detail : undefined;
      setReceiptError(typeof detail === 'string' ? detail : 'Сервер не подтвердил получение чека. Проверьте результат перед повторной отправкой.');
      setReceiptStatus('idle');
    } finally {
      receiptPending.current = false;
    }
  };
  const handleSync = async () => {
    if (receiptId === null || syncPending.current || syncStatus !== 'idle') return;
    syncPending.current = true; setSyncStatus('sending');
    try { await syncReceiptToFridge(receiptId); setSyncStatus('sent'); }
    catch { setSyncStatus('unknown'); }
    finally { syncPending.current = false; }
  };
  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    getFridge(controller.signal).then(result => { setData(result); setState('ready'); }).catch(error => { if (!controller.signal.aborted && !axios.isCancel(error)) setState('error'); });
    return () => controller.abort();
  }, [attempt]);
  const counts = { fresh: 0, soon: 0, expired: 0, unknown: 0 };
  data?.products.forEach(product => { counts[getFreshness(product.expires_at).kind]++; });
  return <div className="fridge-page">
    <div className="fridge-heading"><div><p className="fridge-kicker">ВСЁ ПОД КОНТРОЛЕМ</p><h1>Мой холодильник</h1><p>Следите за продуктами и их свежестью</p></div><div className="fridge-heading__actions"><Button type="button" variant="secondary" disabled={receiptStatus === 'submitting' || scanStatus === 'scanning' || syncStatus === 'sending'} aria-expanded={receiptOpen} onClick={() => { if (receiptOpen) { setReceiptFile(null); setReceiptStatus('idle'); setReceiptError(''); setScanStatus('idle'); setScannedItems([]); setReceiptId(null); setSyncStatus('idle'); } setReceiptOpen(value => !value); }}>{receiptOpen ? 'Скрыть чек' : 'Добавить чек'}</Button><Button type="button" aria-expanded={adding} onClick={() => { setAdding(value => !value); setAdded(false); }}>{adding ? 'Закрыть форму' : '+ Добавить продукт'}</Button><span className="fridge-heading__mark" aria-hidden="true">✳</span></div></div>
    {receiptOpen && <div className="fridge-receipt">
      <ReceiptUpload disabled={receiptStatus === 'submitting' || scanStatus === 'scanning' || syncStatus === 'sending'} onFileChange={file => { setReceiptFile(file); setReceiptVersion(value => value + 1); setReceiptStatus('idle'); setReceiptError(''); setScanStatus('idle'); setScanError(''); setScannedItems([]); setReceiptId(null); setSyncStatus('idle'); }} />
      <p className="fridge-receipt__hint">Распознавание доступно для JPG и заменяет введённый список. При ошибке сервиса бэкенд может вернуть пример вместо реального чека — обязательно проверьте все позиции и количество.</p>
      {receiptFile && scanStatus !== 'done' && receiptStatus === 'idle' && <Button type="button" variant="secondary" loading={scanStatus === 'scanning'} onClick={handleScan}>Распознать чек</Button>}
      {scanError && <p className="receipt-review__error" role="alert">{scanError}</p>}
      {receiptFile && <ReceiptVerification key={receiptVersion} initialItems={scannedItems} isSubmitting={receiptStatus === 'submitting' || scanStatus === 'scanning'} confirmed={receiptStatus === 'confirmed'} onEdit={() => setReceiptError('')} onConfirm={handleConfirm} />}
      {receiptError && <p className="receipt-review__error" role="alert">{receiptError}</p>}
      {receiptStatus === 'confirmed' && <div className="fridge-notice" role="status"><p>Чек сохранён в истории покупок.</p>{syncStatus === 'idle' && <Button type="button" onClick={handleSync}>Перенести продукты в холодильник</Button>}{syncStatus === 'sending' && <span>Запускаем перенос…</span>}{syncStatus === 'sent' && <span>Перенос запущен в фоне. Обновите страницу холодильника через некоторое время.</span>}{syncStatus === 'unknown' && <span>Не удалось узнать результат переноса. Проверьте холодильник перед повторной попыткой, чтобы не добавить продукты дважды.</span>}</div>}
    </div>}
    {added && <div className="fridge-notice" role="status">Продукт добавлен.</div>}
    {adding && <AddFridgeProduct onCancel={() => setAdding(false)} onAdded={() => { setAdding(false); setAdded(true); setAttempt(value => value + 1); }} />}
    {state === 'loading' ? <section className="fridge-message" role="status"><span className="fridge-spinner" aria-hidden="true" />Загружаем продукты…</section> : state === 'error' ? <section className="fridge-message" role="alert"><span className="fridge-message__icon" aria-hidden="true">!</span><h2>Не удалось загрузить холодильник</h2><p>Проверьте соединение с сервером и попробуйте ещё раз.</p><Button type="button" variant="secondary" onClick={() => setAttempt(value => value + 1)}>Повторить</Button></section> : data && <>
      <CapacityCard data={data} />
      <div className="fridge-counters" aria-label="Свежесть продуктов">
        <div className="fridge-counter fridge-counter--fresh"><span>Свежие</span><strong>{counts.fresh}</strong><small>более 2 дней</small></div>
        <div className="fridge-counter fridge-counter--soon"><span>Скоро истекает</span><strong>{counts.soon}</strong><small>сегодня – 2 дня</small></div>
        <div className="fridge-counter fridge-counter--expired"><span>Просрочены</span><strong>{counts.expired}</strong><small>срок уже истёк</small></div>
      </div>
      <section className="fridge-products" aria-labelledby="products-heading"><div className="fridge-products__heading"><div><p className="fridge-kicker">ВАШИ ЗАПАСЫ</p><h2 id="products-heading">Продукты на полках</h2></div><div className="fridge-products__actions"><span className="fridge-products__count">{data.products.length} шт.</span>{data.products.length > 0 && <Button type="button" variant="danger" size="sm" disabled={deleting} onClick={() => setConfirmClear(true)}>Очистить всё</Button>}</div></div>
        {confirmClear && <section className="fridge-confirm" aria-labelledby="fridge-confirm-title"><h3 id="fridge-confirm-title">Удалить все продукты из холодильника?</h3><p>Это действие нельзя отменить.</p><div><Button type="button" variant="danger" disabled={deleting} onClick={() => void handleDelete()}>Удалить все</Button><Button type="button" variant="ghost" disabled={deleting} onClick={() => setConfirmClear(false)}>Отмена</Button></div></section>}
        {deleteError && <p className="fridge-delete-error" role="alert">{deleteError}</p>}
        {counts.unknown > 0 && <p className="fridge-unknown">Без даты срока годности: {counts.unknown}</p>}
        {data.products.length ? <div className="fridge-products__list">{data.products.map(product => <ProductCard key={product.id} product={product} disabled={deleting} onDelete={id => void handleDelete(id)} />)}</div> : <div className="fridge-empty"><span aria-hidden="true">◌</span><h3>Здесь пока пусто</h3><p>Когда в холодильнике появятся продукты, они отобразятся здесь.</p></div>}
      </section>
    </>}
  </div>;
}




