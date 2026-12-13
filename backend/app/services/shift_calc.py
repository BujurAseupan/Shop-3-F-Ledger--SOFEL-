"""Rumus tutup shift (bagian 8 dokumen kebutuhan).

    penjualan tunai = penjualan shift − Σ nontunai
                      (nontunai = penjualan bermetode qris/gofood/grabfood + catatan nontunai manual)
    laci seharusnya = modal_awal + penjualan tunai + uang JNE tunai
                      − setoran_tunai − Σ pengeluaran (sumber_dana = laci)
    selisih         = uang_fisik_akhir − laci seharusnya

Selisih tidak memblokir tutup shift; selisih ≠ 0 hanya menandai perlu alasan.
"""

from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.enums import DepositMetode, MetodeBayar, RecordStatus, SumberDana
from app.models import ExpeditionDeposit, Expense, NoncashPayment, Sale, Shift


def hitung_penjualan_tunai(penjualan: int, nontunai: int) -> int:
    return penjualan - nontunai


def hitung_laci_seharusnya(modal_awal: int, penjualan_tunai: int, jne_tunai: int,
                           setoran_tunai: int, pengeluaran_laci: int) -> int:
    return modal_awal + penjualan_tunai + jne_tunai - setoran_tunai - pengeluaran_laci


def hitung_selisih(uang_fisik_akhir: int, laci_seharusnya: int) -> int:
    return uang_fisik_akhir - laci_seharusnya


@dataclass
class ShiftTotals:
    penjualan: int
    nontunai: int
    jne_tunai: int
    pengeluaran_laci: int

    @property
    def penjualan_tunai(self) -> int:
        return hitung_penjualan_tunai(self.penjualan, self.nontunai)


def _sum(db: Session, col, *where) -> int:
    return int(db.scalar(select(func.coalesce(func.sum(col), 0)).where(*where)) or 0)


def shift_totals(db: Session, shift_id: int) -> ShiftTotals:
    aktif = RecordStatus.aktif
    return ShiftTotals(
        penjualan=_sum(db, Sale.subtotal, Sale.shift_id == shift_id, Sale.status == aktif),
        # nontunai = penjualan yang dibayar nontunai + catatan nontunai manual (penyesuaian)
        nontunai=_sum(db, Sale.subtotal, Sale.shift_id == shift_id, Sale.status == aktif,
                      Sale.metode_bayar != MetodeBayar.tunai)
        + _sum(db, NoncashPayment.nominal, NoncashPayment.shift_id == shift_id,
               NoncashPayment.status == aktif),
        jne_tunai=_sum(db, ExpeditionDeposit.nominal, ExpeditionDeposit.shift_id == shift_id,
                       ExpeditionDeposit.metode == DepositMetode.cash, ExpeditionDeposit.status == aktif),
        pengeluaran_laci=_sum(db, Expense.nominal, Expense.shift_id == shift_id,
                              Expense.sumber_dana == SumberDana.laci, Expense.status == aktif),
    )


def expected_drawer(shift: Shift, totals: ShiftTotals, setoran_tunai: int) -> int:
    return hitung_laci_seharusnya(shift.modal_awal, totals.penjualan_tunai, totals.jne_tunai,
                                  setoran_tunai, totals.pengeluaran_laci)
