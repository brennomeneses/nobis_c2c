import React, { useState, useEffect, useRef } from 'react';
import { SendOutlined, UploadOutlined, ExclamationCircleOutlined } from '@ant-design/icons';
import { Input, Button, Form, message, Upload, Modal } from 'antd';
import type { UploadFile, UploadProps, FormProps } from 'antd';
import { socket } from '../../../socket';
import styled from 'styled-components';
import baseUrl from '../../assets/schemas/baseUrl';
import { canSend, ChatMessage, sendConfirmedMessage } from '../../../chat/serviceChat';

const ResponsiveInput = styled(Input)`
  width: 25vw;
  max-width: 100%;
  @media (max-width: 768px) { width: 50vw; }
`;
type FieldType = { msg?: string };
interface EnviarProps {
  status: string | null;
  roomUuid: string;
  disabled?: boolean;
  inputValue: string;
  setInputValue: (value: string) => void;
  onPersisted: (saved: ChatMessage) => void;
}

const App: React.FC<EnviarProps> = ({ status, roomUuid, disabled, inputValue, setInputValue, onPersisted }) => {
  const [form] = Form.useForm<FieldType>();
  const [userFile, setUserFile] = useState<string | null>(null);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [messageToSend, setMessageToSend] = useState<FieldType | null>(null);
  const inFlight = useRef(false);
  const pending = useRef<AbortController | null>(null);
  const alive = useRef(false);
  const current = useRef({ status, disabled });
  current.current = { status, disabled };

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; pending.current?.abort(); };
  }, []);
  useEffect(() => { form.setFieldsValue({ msg: inputValue }); }, [inputValue, form]);
  useEffect(() => { if (!canSend(status) || disabled) setIsModalVisible(false); }, [status, disabled]);

  const send = async (values: FieldType) => {
    if (inFlight.current || !canSend(current.current.status) || current.current.disabled || loading) return;
    const text = values.msg || '';
    if (Array.from(text).length > 255 || (!text.trim() && !userFile)) {
      message.error('Escreva uma mensagem de até 255 caracteres ou selecione um arquivo.');
      return;
    }
    if (userFile && current.current.status !== 'active') {
      message.error('Os anexos ficam disponíveis após a aceitação do serviço.');
      return;
    }
    inFlight.current = true;
    setSending(true);
    const controller = new AbortController();
    pending.current = controller;
    try {
      const saved = await sendConfirmedMessage(socket, {
        message: text, messageRoomUuid: roomUuid,
        userUuid: localStorage.getItem('userUuid') || '', filename: userFile,
      }, controller.signal);
      if (!alive.current) return;
      onPersisted(saved);
      setInputValue('');
      form.resetFields(['msg']);
      setUserFile(null);
      setFileList([]);
      setMessageToSend(null);
      setIsModalVisible(false);
    } catch (failure) {
      if (alive.current) message.error((failure as Error).message);
    } finally {
      inFlight.current = false;
      if (alive.current) setSending(false);
    }
  };

  const onFinish: FormProps<FieldType>['onFinish'] = (values) => {
    if (inFlight.current) return;
    const phoneRegex = /(\+?\d{1,4}[\s-]?)?(\(?\d{2,3}\)?[\s-]?)?(\d{4,5}[\s-]?\d{4})/;
    if (phoneRegex.test(values.msg || '')) {
      setMessageToSend(values);
      setIsModalVisible(true);
    } else void send(values);
  };

  const props: UploadProps = {
    name: 'file', maxCount: 1, fileList,
    action: `${baseUrl}/messages`,
    headers: { authorization: 'Bearer ' + localStorage.getItem('authToken') },
    disabled: !!disabled || sending || status !== 'active',
    beforeUpload: () => current.current.status === 'active' && !current.current.disabled ? true : Upload.LIST_IGNORE,
    onChange(info) {
      setFileList(info.fileList);
      setLoading(info.file.status === 'uploading');
      if (info.file.status === 'done') {
        const filename = info.file.response;
        if (current.current.status === 'active' && typeof filename === 'string' && Array.from(filename).length <= 255 && !/[\u0000-\u001f\u007f]/.test(filename)) {
          setUserFile(filename);
        } else {
          setUserFile(null);
          message.error('O anexo não está disponível para envio nesta conversa.');
        }
      } else if (info.file.status === 'error') {
        setUserFile(null);
        message.error('Não foi possível anexar o arquivo. Tente novamente.');
      }
    },
    onRemove() { setUserFile(null); setFileList([]); setLoading(false); },
  };

  if (!canSend(status)) return <div style={{ padding: 12 }}><p role="status">
    {status === 'completed' ? 'Este serviço foi concluído. A conversa está disponível apenas para leitura.'
      : status === 'cancelled' ? 'Esta solicitação foi recusada ou cancelada. A conversa está disponível apenas para leitura.'
      : 'Esta conversa está disponível apenas para leitura.'}
  </p>{inputValue && <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>Texto não enviado: {inputValue}</p>}</div>;

  return <div style={{ width: '100%' }}>
    <Form form={form} name="basic" onFinish={onFinish}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, padding: '2%', alignItems: 'flex-start' }}>
        <Form.Item<FieldType> name="msg" rules={[{ validator: (_, value) => {
          const text = typeof value === 'string' ? value : '';
          if (Array.from(text).length > 255) return Promise.reject(new Error('Use no máximo 255 caracteres.'));
          if (!text.trim() && !userFile) return Promise.reject(new Error('Escreva uma mensagem ou selecione um arquivo.'));
          return Promise.resolve();
        } }]}>
          <ResponsiveInput aria-label="Mensagem" autoComplete="off" className="chatInput" placeholder="Escreva uma mensagem..."
            value={inputValue} disabled={!!disabled || sending} maxLength={510} onChange={(event) => setInputValue(event.target.value)} />
        </Form.Item>
        {status === 'active' && <Form.Item><Upload {...props}>
          <Button className="btnPC" disabled={props.disabled}><UploadOutlined /> Selecionar Arquivo</Button>
          <Button className="btnCel" aria-label="Selecionar arquivo" disabled={props.disabled}><UploadOutlined /></Button>
        </Upload></Form.Item>}
        <Form.Item>
          <Button type="primary" loading={sending} disabled={!!disabled || loading || sending} htmlType="submit" className="btnPC" style={{ backgroundColor: '#4C3779' }}>Enviar</Button>
          <Button type="primary" aria-label="Enviar mensagem" loading={sending} disabled={!!disabled || loading || sending} htmlType="submit" className="btnCel" style={{ backgroundColor: '#4C3779' }}><SendOutlined /></Button>
        </Form.Item>
      </div>
    </Form>
    {status === 'pending' && <p style={{ textAlign: 'center', fontSize: 12 }}>Anexos disponíveis após a aceitação.</p>}
    <Modal title={<span><ExclamationCircleOutlined style={{ color: 'orange', marginRight: 8 }} />Atenção</span>}
      open={isModalVisible} onOk={() => { if (messageToSend) void send(messageToSend); }}
      onCancel={() => { if (!sending) { setMessageToSend(null); setIsModalVisible(false); } }}
      confirmLoading={sending} cancelButtonProps={{ disabled: sending }}
      okButtonProps={{ disabled: !!disabled, style: { backgroundColor: '#4C3779' } }} okText="Enviar mesmo assim" cancelText="Cancelar">
      <p>Você está prestes a enviar uma mensagem contendo um número de telefone. Para sua segurança, orientamos que permaneça na Plataforma durante todas as etapas da negociação.</p>
      <p>Deseja prosseguir?</p>
    </Modal>
  </div>;
};
export default App;
