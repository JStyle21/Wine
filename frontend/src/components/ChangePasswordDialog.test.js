import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Simulate } from 'react-dom/test-utils';
import ChangePasswordDialog from './ChangePasswordDialog';
import { api } from '../services/api';
jest.mock('../services/api', () => ({ api: { changePassword: jest.fn() } }));
let root;
let container;
let onChanged;
beforeEach(async () => {
  global.IS_REACT_ACT_ENVIRONMENT=true;
  api.changePassword.mockReset();
  container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);onChanged=jest.fn();
  await act(async()=>root.render(<ChangePasswordDialog onClose={jest.fn()} onChanged={onChanged}/>));
});
afterEach(()=>{act(()=>root.unmount());container.remove();});
const fill=(name,value)=>act(()=>Simulate.change(document.querySelector(`input[name="${name}"]`),{target:{value}}));
const submit=async()=>act(async()=>Simulate.submit(document.querySelector('form')));
function valid(){fill('currentPassword','old-password-long');fill('newPassword','new-password-long');fill('confirmPassword','new-password-long');}
test('validates confirmation before sending credentials',async()=>{
  valid();fill('confirmPassword','different');await submit();
  expect(api.changePassword).not.toHaveBeenCalled();
  expect(document.querySelector('[role="alert"]').textContent).toContain('אינן תואמות');
  expect([...document.querySelectorAll('input')].every(input=>input.type==='password')).toBe(true);
});
test('shows a current-password error and keeps the form available',async()=>{
  valid();api.changePassword.mockRejectedValue({code:'CURRENT_PASSWORD_INCORRECT'});await submit();
  expect(document.querySelector('[role="alert"]').textContent).toContain('הסיסמה הנוכחית שגויה');
  expect(onChanged).not.toHaveBeenCalled();expect(document.querySelector('button[type="submit"]').disabled).toBe(false);
});
test('blocks duplicate submissions during saving and reports success',async()=>{
  let finish;api.changePassword.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));valid();await submit();
  expect(document.querySelector('button[type="submit"]').disabled).toBe(true);
  await submit();expect(api.changePassword).toHaveBeenCalledTimes(1);
  await act(async()=>finish({message:'Password changed'}));expect(onChanged).toHaveBeenCalledTimes(1);
});

test('rejects nine characters and accepts exactly ten',async()=>{
  valid();fill('newPassword','123456789');fill('confirmPassword','123456789');await submit();
  expect(api.changePassword).not.toHaveBeenCalled();
  expect(document.querySelector('[role="alert"]').textContent).toContain('לפחות 10 תווים');
  api.changePassword.mockResolvedValue({message:'Password changed'});
  fill('newPassword','testpass10');fill('confirmPassword','testpass10');await submit();
  expect(api.changePassword).toHaveBeenCalledTimes(1);
  expect(onChanged).toHaveBeenCalledTimes(1);
});
