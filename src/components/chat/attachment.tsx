import React from 'react';
import { Button, Image } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import { canViewAttachments, ChatMessage } from '../../chat/serviceChat';
import baseUrl from '../assets/schemas/baseUrl';

export default function ChatAttachment({ message, status }: { message: ChatMessage; status: string | null }) {
  if (!message.filename) return null;
  if (!canViewAttachments(status)) return <span>{status === 'pending'
    ? 'Os anexos ficam disponíveis após a aceitação do serviço.' : 'Anexo indisponível nesta conversa.'}</span>;
  const url = `${baseUrl}/uploads/${encodeURIComponent(message.filename)}`;
  return /\.(jpg|jpeg|png|gif|bmp|tiff|tif|webp)$/i.test(message.filename)
    ? <Image style={{ maxWidth: 300, width: '100%' }} src={url} />
    : <a href={url} download><Button type="dashed" icon={<DownloadOutlined />}>{message.filename}</Button></a>;
}
