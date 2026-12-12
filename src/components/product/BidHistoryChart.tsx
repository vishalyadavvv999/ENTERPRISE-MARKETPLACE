import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { TrendingUp } from 'lucide-react';
import { AuctionLot } from '../../types';
import { formatDateTime, formatINR } from '../../utils/formatters';

interface BidHistoryChartProps {
  lot: AuctionLot;
}

interface ChartPoint {
  date: Date;
  amount: number;
  bidderCode: string;
  bidderCompany: string;
  isReserve?: boolean;
}

function formatCompactINR(value: number): string {
  if (value >= 10000000) {
    return `₹${(value / 10000000).toFixed(2)}Cr`;
  }
  if (value >= 100000) {
    return `₹${(value / 100000).toFixed(1)}L`;
  }
  if (value >= 1000) {
    return `₹${(value / 1000).toFixed(0)}k`;
  }
  return `₹${value}`;
}

export const BidHistoryChart: React.FC<BidHistoryChartProps> = ({ lot }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(640);
  const [hovered, setHovered] = useState<{
    point: ChartPoint;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const next = Math.max(300, Math.floor(el.getBoundingClientRect().width));
      setWidth(next);
    };
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const points: ChartPoint[] = useMemo(() => {
    const sortedBids = [...lot.bidHistory].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    const startMs = new Date(lot.startDate).getTime();
    const firstBidMs =
      sortedBids.length > 0 ? new Date(sortedBids[0].timestamp).getTime() : Date.now();
    const reserveDate = new Date(
      Number.isNaN(startMs) ? firstBidMs - 3600 * 1000 : Math.min(startMs, firstBidMs - 1800 * 1000)
    );

    const series: ChartPoint[] = [
      {
        date: reserveDate,
        amount: lot.startingPrice,
        bidderCode: 'RESERVE',
        bidderCompany: 'Starting Reserve Price',
        isReserve: true,
      },
      ...sortedBids.map((b) => ({
        date: new Date(b.timestamp),
        amount: b.amount,
        bidderCode: b.bidderCode,
        bidderCompany: b.bidderCompany,
      })),
    ];

    // If a lot has currentBid higher than reserve without itemized bidHistory rows, include current point
    if (sortedBids.length === 0 && lot.currentBid > lot.startingPrice) {
      series.push({
        date: new Date(),
        amount: lot.currentBid,
        bidderCode: 'H1-LEAD',
        bidderCompany: 'Current Highest Bid',
      });
    }

    return series;
  }, [lot.bidHistory, lot.startingPrice, lot.currentBid, lot.startDate]);

  const height = 250;
  const margin = { top: 20, right: 20, bottom: 32, left: 72 };
  const innerWidth = Math.max(100, width - margin.left - margin.right);
  const innerHeight = height - margin.top - margin.bottom;

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || points.length === 0) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const xExtent = d3.extent(points, (d) => d.date) as [Date, Date];
    if (xExtent[0].getTime() === xExtent[1].getTime()) {
      xExtent[1] = new Date(xExtent[0].getTime() + 3600 * 1000);
    }

    const minVal = d3.min(points, (d) => d.amount) ?? lot.startingPrice;
    const maxVal = d3.max(points, (d) => d.amount) ?? lot.currentBid;
    const spread = Math.max(lot.minIncrement * 2, maxVal - minVal);
    const yMin = Math.max(0, minVal - spread * 0.25);
    const yMax = maxVal + spread * 0.25;

    const xScale = d3.scaleTime().domain(xExtent).range([0, innerWidth]);
    const yScale = d3.scaleLinear().domain([yMin, yMax]).nice().range([innerHeight, 0]);

    const defs = svg.append('defs');
    const grad = defs
      .append('linearGradient')
      .attr('id', `bid-area-${lot.id}`)
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    grad.append('stop').attr('offset', '0%').attr('stop-color', '#2457C5').attr('stop-opacity', 0.18);
    grad.append('stop').attr('offset', '100%').attr('stop-color', '#2457C5').attr('stop-opacity', 0.0);

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    // Horizontal gridlines
    const yAxisGrid = d3
      .axisLeft(yScale)
      .ticks(4)
      .tickSize(-innerWidth)
      .tickFormat(() => '');

    g.append('g')
      .attr('class', 'grid')
      .call(yAxisGrid)
      .call((sel) => sel.select('.domain').remove())
      .call((sel) =>
        sel
          .selectAll('line')
          .attr('stroke', '#E5EAF0')
          .attr('stroke-dasharray', '3 3')
      );

    // Reserve baseline line
    const reserveY = yScale(lot.startingPrice);
    g.append('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', reserveY)
      .attr('y2', reserveY)
      .attr('stroke', '#94A3B8')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '4 4');

    // Area & Line generators
    const areaGen = d3
      .area<ChartPoint>()
      .x((d) => xScale(d.date))
      .y0(innerHeight)
      .y1((d) => yScale(d.amount))
      .curve(d3.curveMonotoneX);

    const lineGen = d3
      .line<ChartPoint>()
      .x((d) => xScale(d.date))
      .y((d) => yScale(d.amount))
      .curve(d3.curveMonotoneX);

    g.append('path')
      .datum(points)
      .attr('fill', `url(#bid-area-${lot.id})`)
      .attr('d', areaGen);

    g.append('path')
      .datum(points)
      .attr('fill', 'none')
      .attr('stroke', '#2457C5')
      .attr('stroke-width', 2.25)
      .attr('d', lineGen);

    // Points
    g.selectAll('.bid-dot')
      .data(points)
      .enter()
      .append('circle')
      .attr('class', 'bid-dot')
      .attr('cx', (d) => xScale(d.date))
      .attr('cy', (d) => yScale(d.amount))
      .attr('r', (d) => (d.isReserve ? 3.5 : 4.5))
      .attr('fill', (d) => (d.isReserve ? '#667085' : '#FFFFFF'))
      .attr('stroke', (d) => (d.isReserve ? '#667085' : '#2457C5'))
      .attr('stroke-width', 2);

    // X Axis
    const xAxis = d3
      .axisBottom(xScale)
      .ticks(Math.min(5, Math.max(2, Math.floor(innerWidth / 110))))
      .tickFormat((d) => d3.timeFormat('%d %b %H:%M')(d as Date));

    g.append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(xAxis)
      .call((sel) => sel.select('.domain').attr('stroke', '#E5EAF0'))
      .call((sel) => sel.selectAll('line').attr('stroke', '#E5EAF0'))
      .call((sel) =>
        sel
          .selectAll('text')
          .attr('fill', '#667085')
          .style('font-family', 'IBM Plex Mono, monospace')
          .style('font-size', '11px')
      );

    // Y Axis
    const yAxis = d3
      .axisLeft(yScale)
      .ticks(4)
      .tickFormat((d) => formatCompactINR(Number(d)));

    g.append('g')
      .call(yAxis)
      .call((sel) => sel.select('.domain').remove())
      .call((sel) => sel.selectAll('line').remove())
      .call((sel) =>
        sel
          .selectAll('text')
          .attr('fill', '#667085')
          .style('font-family', 'IBM Plex Mono, monospace')
          .style('font-size', '11px')
      );

    // Hover interaction overlay
    const bisect = d3.bisector<ChartPoint, Date>((d) => d.date).left;
    const focusLine = g
      .append('line')
      .attr('stroke', '#10243A')
      .attr('stroke-opacity', 0.25)
      .attr('stroke-dasharray', '3 3')
      .attr('y1', 0)
      .attr('y2', innerHeight)
      .style('display', 'none');

    const focusRing = g
      .append('circle')
      .attr('r', 6)
      .attr('fill', '#2457C5')
      .attr('stroke', '#FFFFFF')
      .attr('stroke-width', 2)
      .style('display', 'none');

    g.append('rect')
      .attr('width', innerWidth)
      .attr('height', innerHeight)
      .attr('fill', 'transparent')
      .style('cursor', 'crosshair')
      .on('mousemove', function (event) {
        const [mx] = d3.pointer(event);
        const hoveredDate = xScale.invert(mx);
        const idx = bisect(points, hoveredDate, 1);
        const d0 = points[idx - 1];
        const d1 = points[idx];
        let nearest = d0;
        if (d1 && hoveredDate.getTime() - d0.date.getTime() > d1.date.getTime() - hoveredDate.getTime()) {
          nearest = d1;
        }
        if (!nearest) return;

        const px = xScale(nearest.date);
        const py = yScale(nearest.amount);
        focusLine.attr('x1', px).attr('x2', px).style('display', null);
        focusRing.attr('cx', px).attr('cy', py).style('display', null);
        setHovered({
          point: nearest,
          x: px + margin.left,
          y: py + margin.top,
        });
      })
      .on('mouseleave', () => {
        focusLine.style('display', 'none');
        focusRing.style('display', 'none');
        setHovered(null);
      });
  }, [points, width, innerWidth, innerHeight, lot.id, lot.startingPrice, lot.currentBid, lot.minIncrement]);

  const gainPct =
    lot.startingPrice > 0
      ? (((lot.currentBid - lot.startingPrice) / lot.startingPrice) * 100).toFixed(1)
      : '0.0';

  return (
    <div className="rounded-xl border border-[#E5EAF0] bg-white p-6 shadow-sm">
      <div className="flex flex-col justify-between gap-3 border-b border-[#E5EAF0] pb-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#2457C5]" />
            <h2 className="font-display text-lg font-bold text-[#10243A]">
              Bidding History &amp; Price Progression
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#667085]">
            Chronological price trajectory from starting reserve to current highest bid.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs">
          <div>
            <span className="text-[#667085]">Reserve</span>
            <p className="font-mono font-semibold text-[#172B43] tabular-nums">
              {formatINR(lot.startingPrice)}
            </p>
          </div>
          <div className="border-l border-[#E5EAF0] pl-4">
            <span className="text-[#667085]">Current Progression</span>
            <p className="font-mono font-semibold text-[#2457C5] tabular-nums">
              +{gainPct}% ({formatINR(lot.currentBid)})
            </p>
          </div>
        </div>
      </div>

      <div ref={containerRef} className="relative mt-4 w-full">
        <svg
          ref={svgRef}
          width={width}
          height={height}
          className="block w-full overflow-visible"
          role="img"
          aria-label={`Price progression chart for ${lot.title}`}
        />

        {hovered && (
          <div
            className="pointer-events-none absolute z-20 w-56 rounded-lg border border-white/15 bg-[#10243A] p-3 text-xs text-white shadow-lg"
            style={{
              left: Math.min(Math.max(8, hovered.x - 112), Math.max(8, width - 232)),
              top: Math.max(8, hovered.y - 88),
            }}
          >
            <div className="flex items-center justify-between font-mono text-[11px] text-[#F29D38]">
              <span>{hovered.point.bidderCode}</span>
              <span>{formatINR(hovered.point.amount)}</span>
            </div>
            <p className="mt-1 truncate font-semibold text-white">
              {hovered.point.bidderCompany}
            </p>
            <p className="mt-0.5 font-mono text-[10px] text-[#9FB0C4] tabular-nums">
              {formatDateTime(hovered.point.date.toISOString())}
            </p>
          </div>
        )}
      </div>

      {lot.bidHistory.length === 0 && lot.currentBid === lot.startingPrice && (
        <p className="mt-2 text-center text-xs text-[#667085]">
          Showing starting reserve baseline — place a bid to plot live price movement.
        </p>
      )}
    </div>
  );
};
