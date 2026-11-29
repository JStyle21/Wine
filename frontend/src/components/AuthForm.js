import React, { useState } from 'react';
import {
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  IconButton,
  Alert,
  CircularProgress,
  Tooltip,
} from '@mui/material';
import {
  DarkMode as DarkModeIcon,
  LightMode as LightModeIcon,
} from '@mui/icons-material';
import { api } from '../services/api';

function AuthForm({ onSuccess, mode, toggleDarkMode, notice }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const data = await api.login(username, password);
      localStorage.setItem('token', data.token);
      onSuccess(data.user);
    } catch (err) {
      setError(err.status === 401 || err.status === 403
        ? 'שם משתמש או סיסמה שגויים'
        : 'לא ניתן להתחבר לשרת. יש לבדוק שהשרת פועל ולנסות שוב.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box
      dir="rtl"
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'background.default',
        position: 'relative',
        p: 2,
      }}
    >
      <Tooltip title={mode === 'light' ? 'מצב כהה' : 'מצב בהיר'}>
        <IconButton
          onClick={toggleDarkMode}
          sx={{ position: 'absolute', top: 16, left: 16 }}
          aria-label={mode === 'light' ? 'מצב כהה' : 'מצב בהיר'}
        >
          {mode === 'light' ? <DarkModeIcon /> : <LightModeIcon />}
        </IconButton>
      </Tooltip>
      <Paper sx={{ p: { xs: 2, sm: 4 }, maxWidth: 400, width: '100%' }}>
        <Typography variant="h4" component="h1" align="center" gutterBottom color="primary">
          מעקב יינות ומשקאות
        </Typography>
        <Typography variant="h6" align="center" gutterBottom>
          התחברות
        </Typography>

        {notice && <Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert>}
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        <form onSubmit={handleSubmit}>
          <TextField
            fullWidth
            label="שם משתמש"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            margin="normal"
          />
          <TextField
            fullWidth
            label="סיסמה"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            margin="normal"
            inputProps={{ dir: 'ltr', style: { textAlign: 'left' } }}
          />
          <Button
            type="submit"
            fullWidth
            variant="contained"
            size="large"
            disabled={loading}
            sx={{ mt: 2 }}
          >
            {loading ? <CircularProgress size={24} /> : 'התחברות'}
          </Button>
        </form>
      </Paper>
    </Box>
  );
}

export default AuthForm;
