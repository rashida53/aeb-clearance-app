import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation } from '@apollo/client';
import { useLocation, useNavigate } from 'react-router-dom';
import { FaCamera, FaReceipt } from 'react-icons/fa';
import { uploadAchImage as uploadImage } from '../../../utils/cloudinary';
import { GET_CATEGORIES, GET_MY_PAYEE, GET_MY_REIMBURSEMENTS, GET_OPEN_REIMBURSEMENTS } from '../gql/queries';
import { REIMBURSEMENT_UPLOAD_TICKET, SUBMIT_REIMBURSEMENT } from '../gql/mutations';
import deeniyah from '../../../assets/umoor/deeniyah.jpg';
import taalimiyah from '../../../assets/umoor/taalimiyah.jpg';
import fmb from '../../../assets/umoor/fmb.jpg';
import dakhiliyah from '../../../assets/umoor/dakhiliyah.jpg';
import kharejiyah from '../../../assets/umoor/kharejiyah.jpg';
import iqtesadiyah from '../../../assets/umoor/iqtesadiyah.jpg';
import marafiq from '../../../assets/umoor/marafiq.jpg';
import sehat from '../../../assets/umoor/sehat.jpg';
import amlaak from '../../../assets/umoor/amlaak.jpg';
import mawarid from '../../../assets/umoor/mawarid.jpg';
import maaliyah from '../../../assets/umoor/maaliyah.jpg';
import qaza from '../../../assets/umoor/qaza.jpg';

const IMAGES = {
    'Deeniyah': deeniyah,
    'Taalimiyah': taalimiyah,
    'FMB': fmb,
    'Dakhiliyah': dakhiliyah,
    'Kharejiyah': kharejiyah,
    'Iqtesadiyah': iqtesadiyah,
    'Marafiq Burhaniyah': marafiq,
    'Sehat': sehat,
    'Amlaak': amlaak,
    'Mawarid Bashariyah': mawarid,
    'Maaliyah': maaliyah,
    'Qaza': qaza,
};

const MAX_FILE_BYTES = 10 * 1024 * 1024;

const EMPTY_DETAILS = { amount: '', purchaseDate: '', description: '' };

const today = () => new Date().toLocaleDateString('en-CA');

export default function NewRequest() {
    const [picked, setSubcategory] = useState(null);
    const [details, setDetails] = useState(EMPTY_DETAILS);
    const [zelle, setZelle] = useState({ zelle: '', zelleName: '' });
    const [file, setFile] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const fileRef = useRef(null);
    const cameraRef = useRef(null);
    const uploadedRef = useRef(null);
    const navigate = useNavigate();
    const location = useLocation();
    const umoor = location.state?.umoor || null;
    const subcategory = picked?.umoor === umoor ? picked?.name : null;

    const { data: categoryData, loading, error: categoryError } = useQuery(GET_CATEGORIES);
    const { data: payeeData } = useQuery(GET_MY_PAYEE, { fetchPolicy: 'network-only' });
    const [getTicket] = useMutation(REIMBURSEMENT_UPLOAD_TICKET);
    const [submit] = useMutation(SUBMIT_REIMBURSEMENT, {
        refetchQueries: [GET_MY_REIMBURSEMENTS, GET_OPEN_REIMBURSEMENTS, GET_MY_PAYEE],
    });

    useEffect(() => {
        const saved = payeeData?.myPayee;
        if (!saved) return;
        setZelle((current) => ({
            zelle: current.zelle || saved.zelle || '',
            zelleName: current.zelleName || saved.zelleName || '',
        }));
    }, [payeeData]);

    useEffect(() => {
        setError('');
    }, [umoor]);

    const categories = categoryData?.reimbursementCategories || [];
    const selected = categories.find((c) => c.umoor === umoor);

    const complete = Boolean(file)
        && Number(details.amount) > 0
        && [details.purchaseDate, details.description, zelle.zelle, zelle.zelleName].every((value) => value.trim());

    const chooseUmoor = (name) => {
        if (name) {
            navigate(location.pathname, { state: { umoor: name } });
        } else {
            navigate(-1);
        }
        setSubcategory(null);
    };

    const chooseFile = (chosen) => {
        if (!chosen) return;
        if (!chosen.type.startsWith('image/')) {
            setError('The receipt must be a photo or image.');
            return;
        }
        if (chosen.size > MAX_FILE_BYTES) {
            setError('The receipt must be smaller than 10 MB.');
            return;
        }
        setError('');
        setFile(chosen);
    };

    const setDetail = (field) => (e) => setDetails((current) => ({ ...current, [field]: e.target.value }));
    const setPayee = (field) => (e) => setZelle((current) => ({ ...current, [field]: e.target.value }));

    const handleSubmit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            if (uploadedRef.current?.file !== file) {
                const { data } = await getTicket();
                const publicId = await uploadImage(file, data.reimbursementUploadTicket);
                uploadedRef.current = { file, publicId };
            }
            await submit({
                variables: {
                    umoor,
                    subcategory,
                    amount: parseFloat(details.amount),
                    purchaseDate: details.purchaseDate,
                    description: details.description,
                    receipt: uploadedRef.current.publicId,
                    zelle: zelle.zelle,
                    zelleName: zelle.zelleName,
                },
            });
            navigate('/pledges', { replace: true, state: { reimbursementFiled: true } });
        } catch (err) {
            setError(err?.response?.data?.error?.message || err.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <section className="rbSection">
            <h3 className="rbSectionTitle">Select Umoor</h3>

            {loading && <p>Loading…</p>}
            {categoryError && <p className="rbError">{categoryError.message}</p>}

            {!selected && (
                <div className="rbTiles">
                    {categories.map((c, index) => (
                        <button
                            key={c.umoor}
                            type="button"
                            className="rbTile rbUmoorTile"
                            style={{ animationDelay: `${index * 40}ms` }}
                            onClick={() => chooseUmoor(c.umoor)}
                        >
                            <img src={IMAGES[c.umoor]} alt="" />
                            <span>{c.umoor}</span>
                        </button>
                    ))}
                </div>
            )}

            {selected && (
                <div className="rbChosen">
                    <button
                        type="button"
                        className="rbTile rbUmoorTile rbSelected"
                        aria-label={`${selected.umoor}, change umoor`}
                        onClick={() => chooseUmoor(null)}
                        disabled={busy}
                    >
                        <img src={IMAGES[selected.umoor]} alt="" />
                        <span>{selected.umoor}</span>
                    </button>
                    {subcategory && (
                        <button
                            type="button"
                            className="rbTile rbSubTile rbSelected"
                            aria-label={`${subcategory}, change subcategory`}
                            onClick={() => setSubcategory(null)}
                            disabled={busy}
                        >
                            {subcategory}
                        </button>
                    )}
                </div>
            )}

            {selected && !subcategory && (
                <div className="rbTiles" key={selected.umoor}>
                    {selected.subcategories.map((name, index) => (
                        <button
                            key={name}
                            type="button"
                            className="rbTile rbSubTile"
                            style={{ animationDelay: `${index * 60}ms` }}
                            onClick={() => setSubcategory({ umoor, name })}
                        >
                            {name}
                        </button>
                    ))}
                </div>
            )}

            {selected && subcategory && (
                <form className="rbForm" onSubmit={handleSubmit}>
                    <div className="rbPair">
                        <label className="rbField">
                            <span>Amount</span>
                            <input type="number" inputMode="decimal" min="0.01" step="0.01" required value={details.amount} onChange={setDetail('amount')} />
                        </label>
                        <label className="rbField">
                            <span>Date</span>
                            <input type="date" max={today()} required value={details.purchaseDate} onChange={setDetail('purchaseDate')} />
                        </label>
                    </div>
                    <label className="rbField">
                        <span>Description</span>
                        <input type="text" maxLength="500" required value={details.description} onChange={setDetail('description')} />
                    </label>

                    <div className="rbField">
                        <span className="rbFieldLabel">Receipt</span>
                        <input
                            ref={fileRef}
                            type="file"
                            accept="image/*"
                            hidden
                            onChange={(e) => chooseFile(e.target.files[0])}
                        />
                        <input
                            ref={cameraRef}
                            type="file"
                            accept="image/*"
                            capture="user"
                            hidden
                            onChange={(e) => chooseFile(e.target.files[0])}
                        />
                        <button type="button" className="rbDrop rbCamera" onClick={() => cameraRef.current.click()} disabled={busy}>
                            <FaCamera aria-hidden="true" />
                            <span>Take a photo</span>
                        </button>
                        <button type="button" className="rbDrop" onClick={() => fileRef.current.click()} disabled={busy}>
                            <FaReceipt aria-hidden="true" />
                            <span>{file ? file.name : 'Choose a photo of the receipt'}</span>
                        </button>
                    </div>

                    <div className="rbPair">
                        <label className="rbField">
                            <span>Zelle email / mobile</span>
                            <input type="text" required value={zelle.zelle} onChange={setPayee('zelle')} />
                        </label>
                        <label className="rbField">
                            <span>Zelle name</span>
                            <input type="text" maxLength="100" required value={zelle.zelleName} onChange={setPayee('zelleName')} />
                        </label>
                    </div>

                    <button type="submit" className="btnPrimary" disabled={busy || !complete}>
                        {busy ? 'Submitting…' : 'Submit'}
                    </button>
                </form>
            )}

            {error && <p className="rbError" role="alert">{error}</p>}
        </section>
    );
}
