import React, { useState } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, TextField, Button, Typography, Alert, Box } from '@mui/material';
import { api } from '../services/api';

const messages = {
  CURRENT_PASSWORD_INCORRECT: 'הסיסמה הנוכחית שגויה',
  PASSWORD_INVALID: 'הסיסמה החדשה חייבת להכיל לפחות 10 תווים',
  PASSWORD_TOO_LONG: 'הסיסמה החדשה ארוכה מדי. יש לקצר אותה',
  PASSWORD_MISMATCH: 'הסיסמאות החדשות אינן תואמות',
  PASSWORD_UNCHANGED: 'יש לבחור סיסמה שונה מהסיסמה הנוכחית',
  PASSWORD_CONFLICT: 'הסיסמה השתנתה בינתיים. יש להתחבר מחדש',
  TRY_LATER: 'בוצעו ניסיונות רבים מדי. יש לנסות שוב בעוד 15 דקות',
};

export default function ChangePasswordDialog({ onClose, onChanged }) {
  const [values, setValues] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const close = () => { if (!saving) onClose(); };
  const submit = async event => {
    event.preventDefault();
    if (saving) return;
    if (Array.from(values.newPassword).length < 10) { setError(messages.PASSWORD_INVALID); return; }
    if (values.newPassword !== values.confirmPassword) { setError(messages.PASSWORD_MISMATCH); return; }
    if (values.newPassword === values.currentPassword) { setError(messages.PASSWORD_UNCHANGED); return; }
    setError('');
    setSaving(true);
    try {
      await api.changePassword(values);
      onChanged();
    } catch (failure) {
      setError(messages[failure.code] || 'לא ניתן לשנות את הסיסמה. יש לנסות שוב');
      setSaving(false);
    }
  };
  return (
    <Dialog open onClose={close} fullWidth maxWidth="xs" dir="rtl" aria-labelledby="change-password-title" PaperProps={{ sx: { mx: 1, width: 'calc(100% - 16px)' } }}>
      <DialogTitle id="change-password-title">שינוי סיסמה</DialogTitle>
      <Box component="form" onSubmit={submit} aria-busy={saving}>
        <DialogContent dividers>
          <Typography variant="body2" sx={{ mb: 2 }}>לאחר שינוי הסיסמה יש להתחבר מחדש. החיבורים הקיימים ינותקו.</Typography>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          {[
            ['currentPassword', 'סיסמה נוכחית', 'current-password'],
            ['newPassword', 'סיסמה חדשה', 'new-password'],
            ['confirmPassword', 'אימות סיסמה חדשה', 'new-password'],
          ].map(([name, label, autoComplete]) => (
            <Box key={name} sx={{ mb: 2 }}>
              <Typography component="label" htmlFor={`change-${name}`} variant="caption" sx={{ display: 'block', mb: 0.5 }} style={{ textAlign: 'right' }}>{label}</Typography>
              <TextField id={`change-${name}`} name={name} type="password" autoComplete={autoComplete} required fullWidth size="small" disabled={saving} value={values[name]} onChange={event => setValues(previous => ({ ...previous, [name]: event.target.value }))} inputProps={{ dir: 'ltr', style: { textAlign: 'left' } }} helperText={name === 'newPassword' ? 'לפחות 10 תווים' : undefined} />
            </Box>
          ))}
        </DialogContent>
        <DialogActions>
          <Button onClick={close} disabled={saving} color="inherit">ביטול</Button>
          <Button type="submit" disabled={saving} variant="contained">{saving ? 'מעדכן...' : 'עדכן סיסמה'}</Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
