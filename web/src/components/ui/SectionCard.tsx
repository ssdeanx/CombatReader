import { Card, CardContent, Box, Typography, type SxProps, type Theme } from '@mui/material';
import type { ReactNode } from 'react';
import { GRADIENTS } from '../../theme';

export interface SectionCardProps {
  /** Section heading shown in the header row. */
  title: ReactNode;
  /** Optional leading icon (typically an @mui/icons-material node). */
  icon?: ReactNode;
  /** Optional trailing control (button, chip, menu…) aligned right. */
  action?: ReactNode;
  /** Card body. */
  children: ReactNode;
  /** Extra styles applied to the Card root. */
  sx?: SxProps<Theme>;
  /** Extra styles applied to the inner CardContent. */
  contentSx?: SxProps<Theme>;
}

/**
 * Reusable section container: a header row (icon + title + action) above a
 * gradient top-border accent, with body content in a CardContent. Built on
 * the themed MUI Card so it inherits the hover / border treatment.
 */
export default function SectionCard({
  title,
  icon,
  action,
  children,
  sx,
  contentSx,
}: SectionCardProps) {
  const label = typeof title === 'string' ? title : undefined;
  return (
    <Card
      component="section"
      aria-label={label}
      sx={{
        '&::before': {
          content: '""',
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 3,
          backgroundImage: GRADIENTS.gold,
          opacity: 0.85,
        },
        ...sx,
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          px: 2.5,
          py: 1.75,
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        {icon && (
          <Box
            component="span"
            aria-hidden={typeof icon === 'string' ? undefined : true}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'primary.main',
              fontSize: 22,
              lineHeight: 1,
            }}
          >
            {icon}
          </Box>
        )}
        <Typography
          variant="h6"
          component="h2"
          id={label ? `section-${label.replace(/\s+/g, '-').toLowerCase()}` : undefined}
          sx={{ flexGrow: 1, fontSize: '1.02rem', lineHeight: 1.3 }}
        >
          {title}
        </Typography>
        {action && (
          <Box sx={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>{action}</Box>
        )}
      </Box>
      <CardContent sx={{ p: 2.5, '&:last-child': { pb: 2.5 }, ...contentSx }}>{children}</CardContent>
    </Card>
  );
}
